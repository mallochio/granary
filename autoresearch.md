# Autoresearch: Recording Flow

## Objective
Implement Phase 7 of the production readiness blueprint: a local recording flow leveraging `ffmpeg` to capture microphone input as a meeting asset.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/recording/ffmpeg-recorder.ts` & `.test.ts`
- `apps/tui/src/cli/build-runtime.ts` (to wire the record command)
- `apps/tui/src/cli/record.test.ts` (new)

## Constraints
- TDD Workflow. Write failing test, implement, watch pass.
- Abstract OS-specific logic via FFMPEG interfaces. Target `ffmpeg -f avfoundation` style inputs for tests/mocks matching macOS baseline, or generic device mocking.
- `granary record` must create an imported meeting state just like `granary import`.
