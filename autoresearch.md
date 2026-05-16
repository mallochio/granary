# Autoresearch: Blueprint Hardening

## Objective
Harden the MVP implementation to strictly follow the TypeScript/OpenTUI rewrite plan. This involves:
1. Standardizing provider and domain contracts.
2. Making the meeting timeline the canonical artifact.
3. Reworking notes generation to consume the timeline.
4. Implementing meeting-specific chat correctly (with timestamp citations).
5. Hardening SQLite memory search.
6. Clearly scoping the recording posture (experimental, no fake fallbacks).
7. Expanding the TUI model.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed (count, higher is better)

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/domain/*.ts`
- `apps/tui/src/pipeline/*.ts`
- `apps/tui/src/cli/*.ts`
- `apps/tui/src/memory/*.ts`
- `apps/tui/src/providers/**/*.ts`
- `apps/tui/src/recording/*.ts`
- `apps/tui/src/tui/*.ts`

## Constraints
- Tests must pass.
- No live API calls in CI.
- No secrets.
- Chat answers must cite timestamps when discussing a specific meeting.
- Record command must be experimental and not silently no-op.
