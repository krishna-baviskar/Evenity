# Git workflow

Start with a fresh repository and make its first commit after receiving the assessment. Use Conventional Commits with practical scopes, such as `test(auth): specify registration response (RED)`, `feat(auth): return registration response (GREEN)` and `refactor(auth): simplify account creation`.

## TDD commits

1. Write one behaviour test. Run it and record the command, result and reason it failed. Commit RED before implementing the behaviour.
2. Make the minimal implementation, rerun the targeted test, and check regression tests. Commit GREEN after seeing them pass.
3. Refactor when there is a concrete improvement. Verify the tests stay green and commit separately.

CI intentionally reports a RED test as a failure. A subsequent GREEN commit restores passing CI. Keep the commits and their original dates in the submitted history.

## AI co-authorship

Describe each AI tool’s actual contribution in the commit body. Codex is the sole AI co-author for Evenity. Include this exact trailer once for every Codex-assisted commit, with two empty lines between the body and the trailer.

```text
Co-authored-by: Codex <199175422+chatgpt-codex-connector[bot]@users.noreply.github.com>
```

Save a reviewed multiline message to a local file and use `git commit --cleanup=verbatim -F <message-file>` to preserve the blank lines. Review staged content with `git diff --cached --check` and `git diff --cached` before committing. Verify the recorded subject, body and date with `git log -1 --format=fuller`. Use `git log -1 --format=%B | git interpret-trailers --parse` to confirm that each Codex-assisted commit has one AI co-author trailer and that it matches the line above.

## Session exports and submission

Follow the [history workflow](../prompts/README.md) after the relevant sessions close. Stage reviewed originals or permitted public share links. Use a descriptive commit such as `docs: preserve reviewed AI assessment sessions` and include the Codex trailer if Codex assisted.

Verify the README setup, screenshots, AI reflection, test report and traceability from a clean checkout. Supply a public GitHub repository link or use the bundle route below.

```console
git bundle create "First Last.bundle" --all
git bundle verify "First Last.bundle"
```

Commit the intended submission files before bundling. Replace the example filename with the developer’s full name. Verify the bundle and upload it through the link supplied by Incubyte. A live deployment link is an optional brownie point.
