# Fresh Autoresearch Handoff Prompt

You are starting from a clean context in `/Users/sid/Projects/granary`.

Goal: finish the TypeScript/OpenTUI Granary rewrite into a minimal usable meeting intelligence TUI app.

Important: do not use old autoresearch state. The previous `autoresearch.*` files were intentionally deleted so you can create a fresh session from the current code state.

Start by reading `docs/typescript-opentui-rewrite-plan.md`, especially `Current Implementation State for Fresh Autoresearch Agents` near the bottom. That section is the source of truth for what is already implemented and what remains.

Set up autoresearch from scratch:

- Create a new autoresearch branch if needed.
- Write fresh `autoresearch.md`, `autoresearch.sh`, and `autoresearch.checks.sh`.
- Use primary metric `failing_tests`, lower is better.
- Use secondary metric `tests_passed`.
- The benchmark/check command should run `bun test apps/tui/src`.
- The wrapper script should emit `METRIC failing_tests=<n>` and `METRIC tests_passed=<n>`.
- Create `autoresearch.config.json` with `maxIterations: 10` unless you revise the remaining chunk estimate after reading the plan.

Constraints:

- Follow TDD: write a failing test first, watch it fail, then implement the smallest behavior change.
- Keep `bun test apps/tui/src` passing for every kept run.
- Do not delete `legacy/`.
- Do not commit or print real API keys.
- Do not call the live Interhuman API unless the user explicitly provides a key and asks for live verification.
- Preserve `process --demo` as local/no-external-API/no-shell-command by default.
- Do not overfit tests; tests should express user-visible behavior or stable module contracts.

Recommended chunk plan and max iteration basis:

1. Finish configured built-ins/default runtime Interhuman wiring.
2. Persist processing failure metadata and/or processing logs.
3. Add finer processing stage tracking.
4. Add a real or file-backed transcription provider adapter seam.
5. Add LLM provider adapter seam for notes/chat with injected fetch.
6. Add chat persistence and command path using `chat.jsonl`.
7. Build concrete OpenTUI renderer around existing models behind injected seams.
8. Improve meeting detail states for failed/processing/partial artifacts.
9. Update README with current commands/provider env vars/demo workflow.
10. Final cleanup/docs/storage alignment and full verification.

Suggested `autoresearch.config.json`:

```json
{
  "workingDir": "/Users/sid/Projects/granary",
  "maxIterations": 10
}
```

After setup, run baseline, log it, then immediately start the loop. Pick the highest-leverage chunk from the list above and continue until max iterations or interruption.
