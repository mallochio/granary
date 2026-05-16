# Autoresearch: OpenTUI Rendering Implementation

## Objective
Implement concrete OpenTUI rendering for `granary open` while preserving the existing model/rendering seams and current testability. We are following a TDD approach where we write failing tests first, then implement the functionality.

## Metrics
- **Primary**: failing_tests (count, lower is better) — Since we are doing TDD, this metric will bounce up when we write a failing test, and drop back down to 0 when we implement the fix.
- **Secondary**: tests_passed — tracks overall progress and prevents regressions.

## How to Run
`./autoresearch.sh` — parses `bun test apps/tui/src` output and prints metrics.

## Files in Scope
- `apps/tui/src/tui/open-tui-app.ts` / `open-tui-renderer.ts` / `meeting-detail-model.ts`
- `apps/tui/src/cli/build-runtime.ts`
- Tests: `open-tui-renderer.test.ts`, `open-dashboard.test.ts`, `open-meeting.test.ts`, `processed-meeting-tui-model.test.ts` (new)

## Off Limits
- `legacy/` directory (DO NOT TOUCH or DELETE).
- Real API calls (preserve `process --demo` as the default no-external-API behavior).
- Provider implementations (transcription, interhuman, LLM).

## Constraints
- **TDD Workflow**: Write the failing test first, see it fail (`failing_tests` > 0), then implement the smallest fix to make it pass (`failing_tests` = 0).
- Terminal code must remain behind injected seams. Tests should not depend on real TTY behavior.

## What's Been Tried
- Baseline: 71 tests passing, 0 failing.
- Next step: Add `renderTuiModelText(model)` test in `open-tui-renderer.test.ts`.
