# Autoresearch: Production LLM Notes

## Objective
Implement Phase 4 of the blueprint: Upgrade the LLM notes prompt to be production-ready. The new prompt should use transcript data, social signals, and memory, and organize the output into distinct sections with timestamp citations.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/pipeline/generate-notes.ts` & `.test.ts`
- `apps/tui/src/pipeline/process-meeting.ts` (to wire the new prompt function)

## Constraints
- TDD Workflow.
- Prompt should require timestamp citations for the current meeting.
- Keep sensitive data bounded.
- Rephrase social signals cautiously (e.g., "may indicate", "observable cue").
