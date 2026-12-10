#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$CodexHome = $(if ($env:CODEX_HOME) { $env:CODEX_HOME } elseif ($env:USERPROFILE) {
        Join-Path $env:USERPROFILE '.codex'
    }),
    [guid[]]$SessionId = @(),
    [switch]$CheckOnly
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($CodexHome)) {
    Write-Warning 'No Codex home was found. Pass -CodexHome with the local profile path.'
    exit 1
}

$projectRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')).TrimEnd('\')
$destination = Join-Path $projectRoot 'prompts\codex'
$historyRoot = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($CodexHome)
$rolloutPattern = '^rollout-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-(?<id>[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.jsonl$'
$pathComparison = [StringComparison]::OrdinalIgnoreCase
$utf8 = [Text.UTF8Encoding]::new($false, $true)
$counts = [ordered]@{
    Matched = 0; Copied = 0; Ready = 0; Unchanged = 0; Deferred = 0
    Incomplete = 0; Unavailable = 0; Missing = 0; Conflicts = 0
}
$seen = [Collections.Generic.HashSet[guid]]::new()
$currentId = [guid]::Empty
$hasCurrentId = [guid]::TryParse($env:CODEX_THREAD_ID, [ref]$currentId)

function Get-RolloutFile([string]$Root) {
    $pending = [Collections.Generic.Stack[string]]::new()
    $pending.Push($Root)

    while ($pending.Count -gt 0) {
        $directory = $pending.Pop()
        try {
            $children = Get-ChildItem -LiteralPath $directory -Force
        } catch {
            $counts.Unavailable++
            Write-Warning 'A history directory could not be read. Verify access and rerun the export.'
            continue
        }

        foreach ($child in $children) {
            if ($child.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                continue
            }
            if ($child.PSIsContainer) {
                $pending.Push($child.FullName)
            } elseif ($child.Name -match $rolloutPattern) {
                $child
            }
        }
    }
}

function Test-ProjectPath([string]$Directory) {
    $path = $Directory.Replace('/', '\')
    if ($path.StartsWith('\\?\UNC\', $pathComparison)) {
        $path = '\\' + $path.Substring(8)
    } elseif ($path.StartsWith('\\?\', $pathComparison)) {
        $path = $path.Substring(4)
    }
    if ($path -notmatch '^(?:[a-zA-Z]:\\|\\\\[^\\]+\\[^\\]+)') {
        throw [FormatException]::new('Session working directory is missing or invalid.')
    }

    $path = [IO.Path]::GetFullPath($path).TrimEnd('\')
    return $path.Equals($projectRoot, $pathComparison) -or
        $path.StartsWith($projectRoot + '\', $pathComparison)
}

function Read-RolloutMetadata([IO.FileStream]$Stream, [guid]$Id) {
    $reader = [IO.StreamReader]::new($Stream, $utf8, $false, 4096, $true)
    try {
        $record = $reader.ReadLine() | ConvertFrom-Json
        if ($record.type -ne 'session_meta' -or [guid]$record.payload.id -ne $Id) {
            throw [FormatException]::new('Missing or mismatched rollout metadata.')
        }
        return $record.payload
    } finally {
        $reader.Dispose()
    }
}

function Test-RolloutRecords([IO.FileStream]$Stream) {
    if ($Stream.Length -eq 0) { return $false }
    $Stream.Position = $Stream.Length - 1
    if ($Stream.ReadByte() -ne 10) { return $false }
    $Stream.Position = 0

    $reader = [IO.StreamReader]::new($Stream, $utf8, $false, 4096, $true)
    try {
        while ($null -ne ($line = $reader.ReadLine())) {
            if ([string]::IsNullOrWhiteSpace($line)) { return $false }
            $record = $line | ConvertFrom-Json
            if ($record.type -isnot [string] -or $record.type.Length -eq 0) { return $false }
        }
        return $true
    } catch {
        return $false
    } finally {
        $reader.Dispose()
    }
}

foreach ($path in @((Split-Path -Parent $destination), $destination)) {
    $folder = Get-Item -LiteralPath $path -Force
    if (!$folder.PSIsContainer -or ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Expected physical prompts and prompts/codex directories in the repository.'
    }
}

$availableRoots = 0
foreach ($name in @('sessions', 'archived_sessions')) {
    try {
        $folder = Get-Item -LiteralPath (Join-Path $historyRoot $name) -Force
        if (!$folder.PSIsContainer -or ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'Expected a physical session directory.'
        }
    } catch [System.Management.Automation.ItemNotFoundException] {
        Write-Verbose "History directory '$name' is missing."
        continue
    } catch {
        $counts.Unavailable++
        Write-Warning "History directory '$name' is unavailable."
        continue
    }

    $availableRoots++
    foreach ($file in Get-RolloutFile $folder.FullName) {
        $id = [guid]([regex]::Match($file.Name, $rolloutPattern, 'IgnoreCase').Groups['id'].Value)
        $null = $seen.Add($id)
        $source = $null
        $temporaryPath = $null

        try {
            $metadataStream = [IO.File]::Open($file.FullName, 'Open', 'Read', 'ReadWrite')
            try {
                $metadata = Read-RolloutMetadata $metadataStream $id
            } finally {
                $metadataStream.Dispose()
            }
            if ($SessionId -notcontains $id -and !(Test-ProjectPath $metadata.cwd)) { continue }

            $counts.Matched++
            if ($hasCurrentId -and $id -eq $currentId) {
                $counts.Deferred++
                Write-Warning "Active session deferred ($($file.Name)). Export after it closes."
                continue
            }

            # Deny concurrent writes while validating and copying this snapshot.
            $source = [IO.File]::Open($file.FullName, 'Open', 'Read', 'Read')
            $null = Read-RolloutMetadata $source $id
            if (!(Test-RolloutRecords $source)) {
                $counts.Incomplete++
                Write-Warning "Incomplete or invalid JSONL ($($file.Name))."
                continue
            }

            $source.Position = 0
            $sourceHash = (Get-FileHash -InputStream $source -Algorithm SHA256).Hash
            $target = Join-Path $destination $file.Name
            $existing = Get-Item -LiteralPath $target -Force -ErrorAction SilentlyContinue
            if ($null -ne $existing) {
                if (!$existing.PSIsContainer -and
                    !($existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -and
                    (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -eq $sourceHash) {
                    $counts.Unchanged++
                } else {
                    $counts.Conflicts++
                    Write-Warning "Existing export differs ($($file.Name)). Review it before replacing."
                }
                continue
            }
            if ($CheckOnly) {
                $counts.Ready++
                continue
            }

            $temporaryPath = Join-Path $destination ('.export-' + [guid]::NewGuid() + '.tmp')
            $output = [IO.File]::Open($temporaryPath, 'CreateNew', 'Write', 'None')
            try {
                $source.Position = 0
                $source.CopyTo($output)
            } finally {
                $output.Dispose()
            }
            if ((Get-FileHash -LiteralPath $temporaryPath -Algorithm SHA256).Hash -ne $sourceHash) {
                throw [IO.IOException]::new('Copy verification failed.')
            }
            [IO.File]::Move($temporaryPath, $target)
            $counts.Copied++
        } catch [IO.IOException], [UnauthorizedAccessException] {
            $counts.Unavailable++
            Write-Warning "Rollout could not be read or copied ($($file.Name)). It may still be open."
        } catch {
            $counts.Incomplete++
            Write-Warning "Rollout metadata or format could not be verified ($($file.Name))."
        } finally {
            if ($null -ne $source) { $source.Dispose() }
            if ($null -ne $temporaryPath -and [IO.File]::Exists($temporaryPath)) {
                [IO.File]::Delete($temporaryPath)
            }
        }
    }
}

foreach ($id in $SessionId) {
    if (!$seen.Contains($id)) {
        $counts.Missing++
        Write-Warning "Requested session was not found ($id)."
    }
}
if ($availableRoots -eq 0 -or $counts.Matched -eq 0) {
    $counts.Missing++
    Write-Warning 'No matching local rollouts were available. Check the Codex home and session inventory.'
}

if ($CheckOnly) { Write-Output 'Check only. No transcripts copied.' }
[pscustomobject]$counts | Format-List
$issues = $counts.Missing + $counts.Incomplete + $counts.Unavailable + $counts.Conflicts + $counts.Deferred
if ($issues -gt 0) { exit 1 }
exit 0
