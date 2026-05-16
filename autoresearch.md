# Autoresearch: TypeScript/OpenTUI Granary Completion

## Objective
Build the TypeScript-only Granary rewrite into a working, minimal, extensible OpenTUI Granola-style meeting app. The app should import meetings, support a local demo processing path without external APIs, prepare the architecture for real transcription/LLM/Interhuman providers, and keep the legacy Swift/OpenOats app under `legacy/`.

This is a correctness/completion loop, not a performance benchmark. The primary optimization target is fewer failing tests while increasing verified behavior. Do not overfit to test internals; tests should represent user-visible behavior or stable module contracts.

## Metrics
- **Primary**: `failing_tests` (unitless, lower is better) — must stay at 0 for kept runs.
- **Secondary**: `tests_passed` — tracks behavior coverage growth.

## How to Run
`./autoresearch.sh` — runs the TypeScript test suite and emits `METRIC failing_tests=<n>` and `METRIC tests_passed=<n>`.

## Files in Scope
- `apps/tui/src/**` — TypeScript app, CLI, TUI, extension harness, providers, storage, pipeline.
- `docs/typescript-opentui-rewrite-plan.md` — plan; update when implemented scope changes.
- `README.md` — user-facing status and commands.
- `package.json`, `bun.lock`, `.gitignore` — TypeScript app setup.
- `autoresearch.md`, `autoresearch.sh`, `autoresearch.checks.sh`, `autoresearch.ideas.md` — autoresearch state and checks.

## Off Limits
- Do not delete `legacy/`; old OpenOats/Swift code must remain preserved there.
- Do not put real API keys in the repo.
- Do not call live Interhuman API until the user provides a key and asks for live verification.
- Do not add benchmark-specific shortcuts or hard-coded behavior that only satisfies tests.

## Constraints
- Follow TDD: write failing tests first, watch them fail, then implement minimal code.
- Every kept run must pass `bun test apps/tui/src`.
- Use Bun/TypeScript.
- Keep external dependencies minimal. `@opentui/core` is already installed.
- Prefer injected providers/runners for testability.

## What's Been Tried
- Established TypeScript scaffold and moved legacy Swift/OpenOats code under `legacy/`.
- Added extension registry for social analysis, transcription, LLM, and commands.
- Added duplicate ID validation for extension registrations.
- Added built-in Interhuman extension stub and injectable Interhuman client tested with mocked fetch.
- Added transcript normalization, speaker clip planning, ffmpeg command builders, social signal remapping, and timeline synthesis.
- Added file meeting store import/list behavior.
- Added notes and chat prompt builders with cautious social-signal language.
- Added demo `process --demo` path that writes notes without external APIs.
- Added CLI runtime seams and replaced executable with a thin tested path.

## Next Promising Work
- Ensure this branch contains the full TDD implementation state from reflog commit `24066b7` and continue from there.
- Add `autoresearch.sh` and checks script.
- Add meeting artifact loading so `open` can display processed meeting data.
- Build actual OpenTUI rendering around the tested TUI model.
- Wire non-demo processing stages behind provider interfaces.
