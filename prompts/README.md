# AI conversation history

Incubyte requires every relevant assessment session in its original file format or via a permitted public share link. Keep Codex originals in `codex/` and developer-supplied ChatGPT exports or public share links in `chatgpt/`. Preserve native filenames and bytes. Keep a complete named copy only if the tool lacks saved history and an export option.

## Export Codex history

The Windows Codex client observed during Phase 1 stores native JSONL rollouts under `%USERPROFILE%\.codex\sessions\YYYY\MM\DD\`. It supplies a `session_meta` record with the working directory. The exporter scans `sessions` and `archived_sessions` under `CODEX_HOME` when set, or under the default Codex home. It matches the normalized repository path and its subdirectories. Use `-CodexHome` for a separate local profile and `-SessionId` for known assessment sessions originally opened in another working directory. Sessions from other devices or cloud clients may require their own export.

After closing the relevant Codex sessions, run from the repository root in a separate PowerShell terminal.

```powershell
powershell.exe -NoProfile -File .\scripts\export-codex-history.ps1
```

Use `-CheckOnly` to inspect candidates without copying. The exporter defers the session identified by the current `CODEX_THREAD_ID`, detects malformed or truncated JSONL, and verifies each copy by SHA-256. Identical files are left in place. A differing existing file is reported as a conflict, including a sanitized file or an earlier snapshot. Keep the reviewed version until you reconcile that conflict. A structurally valid snapshot establishes byte integrity. Close the client sessions before the final export and reconcile the summary with your complete session inventory.

## Review before publishing

1. Include every relevant Codex and ChatGPT session. Use the developer’s complete ChatGPT export or a permitted public share link. Verify links work as intended.
2. Review the transcripts for credentials, personal information and local file paths. The assessment allows redacting only those categories. Preserve every other line and the original file format.
3. The raw export folders are ignored by Git. Stage each reviewed file explicitly using `git add -f -- <reviewed-file>`. Inspect the staged diff and verify that all intended sessions or links are represented.
4. Commit the reviewed history following the [commit and submission workflow](../docs/GIT-WORKFLOW.md). Repeat the export and review for further assessment sessions.
