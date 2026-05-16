# Autoresearch: Memory Database

## Objective
Implement Phase 5 of the Granary production readiness blueprint: a local SQLite memory store that supports storing meeting documents and performing FTS keyword searches.

## Metrics
- **Primary**: failing_tests (count, lower is better)
- **Secondary**: tests_passed

## How to Run
`./autoresearch.sh`

## Files in Scope
- `apps/tui/src/memory/sqlite-memory-store.ts` & `.test.ts`
- `apps/tui/src/memory/memory-store.ts`

## Constraints
- TDD Workflow. Write tests first, watch fail, implement, watch pass.
- Use `bun:sqlite` built-in module for the database. No external dependencies.
- Implement standard FTS5 keyword search.
