# Evenity engineering instructions

Evenity is an original Event Ticket Booking System for the Incubyte TDD Kata. The tagline is **Go Beyond. Go Live.** Keep the architecture a modular monolith with a React SPA, an Express API and PostgreSQL. Work from the assessment requirements in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md), which record the PDF page and exact routes.

## Development workflow

- Build from scratch. Never clone, copy or adapt another assessment solution. Keep the first commit date after the date the developer received the assessment and preserve the actual development history.
- Follow the active phase agreed with the developer. Phase 1 covers architecture, assessment documentation and an infrastructure scaffold. Begin product behaviour in Phase 2.
- For each behaviour, write the smallest meaningful test, run it and verify the intended failure. Commit RED before writing the implementation. Make the smallest passing change, run the target and regression tests, and commit GREEN. Refactor in a separate verified commit when it adds value.
- Use descriptive Conventional Commit messages. Describe each AI tool’s actual contribution in the body. Add two empty lines before the trailers and include `Co-authored-by: Codex <199175422+chatgpt-codex-connector[bot]@users.noreply.github.com>` whenever Codex contributed. Add a trailer for every other contributing AI tool.
- Preserve all relevant AI sessions in `prompts/` in their native format or as assessment-permitted public share links. Finalize local exports after the sessions close. Review for credentials, personal information and local file paths before publication. Follow the [history workflow](prompts/README.md) and [Git workflow](docs/GIT-WORKFLOW.md).
- Run the commands relevant to touched code. Report actual exit statuses, test scope and blockers. Never invent history, coverage, test results, screenshots or benchmarks.

## Implementation standards

- Use strict TypeScript and clear names. Keep routing, validation, business rules, persistence and presentation separate. Add dependencies when they serve a concrete behaviour.
- Preserve the assessment methods, paths and access rules. Validate untrusted input at the boundary. Hash passwords with Argon2id, keep credentials out of logs and public files, and enforce identity and role checks on the server. Provision admins through a controlled operational path.
- Write integration tests against isolated PostgreSQL using the test role. Use injectable clocks for time rules. Exercise rollback and concurrent booking and cancellation with separate connections. Update inventory and bookings atomically and preserve historical prices.
- Keep every core flow keyboard-accessible and usable with reduced motion or without WebGL. Verify forms, focus, labels, feedback and mobile layouts. Treat cinematic rendering as progressive enhancement.
- Keep requirements, traceability, ADRs, setup instructions and evidence aligned with the implementation. Mark a requirement complete only when the implementation and verification are both recorded.
