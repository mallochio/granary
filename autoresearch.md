# Autoresearch: Remaining Blueprint Implementation

## Objective
Complete the remaining steps from the implementation plan after media mode support:
1. Type/build safety cleanup.
2. Docs-backed Interhuman provider compatibility.
3. Structured notes artifacts and timeline note events.
4. Meeting chat persistence with citations-ready shape.
5. Speaker rename CLI and speaker label propagation.
6. Privacy lifecycle commands for deleting meetings and memory references.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed (count, higher is better)

## How to Run
`./autoresearch.sh` — outputs METRIC lines.
`autoresearch.checks.sh` runs a Bun build as correctness backpressure after passing experiments.

## Files in Scope
- `apps/tui/src/domain/*.ts` — canonical domain types.
- `apps/tui/src/storage/*.ts` — meeting media, artifacts, and deletion lifecycle.
- `apps/tui/src/pipeline/*.ts` — notes, timeline, chat persistence, processing.
- `apps/tui/src/cli/*.ts` — command routing/runtime.
- `apps/tui/src/providers/interhuman/*.ts` — Interhuman upload analysis mapping.
- `apps/tui/src/extensions/interhuman/*.ts` — provider wiring.
- `apps/tui/src/tui/*.ts` — display structured artifacts when needed.
- `docs/*.md`, `README.md` — docs only when behavior changes.

## Off Limits
- No real API keys or secrets.
- No live API calls in tests.
- Do not remove legacy directories or unrelated app code.
- Do not cheat benchmark/test counts with test-only branches.

## Constraints
- Use TDD: write/update a failing behavior test before implementation for each feature slice.
- Keep `bun test apps/tui/src` green.
- Keep `bun build --target=bun apps/tui/src/cli/index.ts --outdir dist` green.
- Keep terminal/TTY rendering behind injected seams.
- Keep changes small and modular, mirroring the extension/provider harness style.

## What's Been Tried
- Current working baseline includes explicit media mode support: video imports still run social analysis; audio imports/recordings skip video social analysis and transcribe original audio.
- Step 1 added `notes.structured.json` via a conservative markdown-heading parser.
- Step 2 appended parsed note sections to canonical `timeline.json` as `note` events. Citation IDs are still empty and startMs defaults to 0.
- Step 3 persisted meeting-specific CLI chat to `analysis/chat.jsonl`; cross-meeting chat remains read-only.
- Step 4 added `rename-speaker` command that mutates `meeting.json` speaker labels.
- Step 5 added `deleteMeeting` storage helper and `granary delete <meeting-id>` to remove files plus SQLite memory rows.
- Step 6 hardened Interhuman signal normalization by dropping malformed signals without timestamp boundaries, preventing NaN timeline values.
- Steps 7-9 removed several any-casts from prompt builders, TUI renderers, and processMeeting.
- Step 10 made TUI processed meeting model render note-derived Action Items and Decisions panes.
- Current test count is 103 passing.
