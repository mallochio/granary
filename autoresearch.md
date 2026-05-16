# Autoresearch: Interhuman Provider

## Objective
Implement Phase 3 of the blueprint: Finalize the `InterhumanClient` mapping based on the likely shape of their `Signals API` (which we found returns timestamps, signals, probabilities, and rationales for multi-modal analysis).

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/providers/interhuman/interhuman-client.ts` & `.test.ts`
- `apps/tui/src/extensions/interhuman/provider.ts`

## Constraints
- TDD Workflow.
- Map the hypothetical but heavily researched Inter-1 endpoint schema gracefully to our `SocialAnalysisProvider` contract.
- Fall back to standard mocked HTTP validations.
