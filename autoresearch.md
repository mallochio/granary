# Autoresearch: Memory Chat & Search Flow

## Objective
Implement Phase 6 of the production readiness blueprint: Chatting across meetings and directly querying the local memory database. Add CLI commands `granary memory search <query>` and `granary chat <meeting-id>` / `granary chat --all`.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/cli/search-memory.test.ts` (new)
- `apps/tui/src/cli/chat-meetings.test.ts` (new)
- `apps/tui/src/cli/build-runtime.ts` (to wire commands)
- `apps/tui/src/pipeline/chat.ts` (update for retrieved context)

## Constraints
- TDD Workflow.
- Ensure that memory querying surfaces the SQLite keyword data via the `MemoryStore`.
- Connect the returned contextual data as citation context into the LLM logic for the chat prompt.
