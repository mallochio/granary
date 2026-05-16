# Autoresearch: Finish TypeScript/OpenTUI Granary Rewrite

## Objective
Complete the remaining TDD chunks of the Granary meeting intelligence TUI app rewrite, starting from the highest-leverage work. The app is a terminal-first meeting analysis pipeline that imports recordings, transcribes with speaker diarization, analyzes social signals via Interhuman, generates notes, and lets users chat with meetings.

## Metrics
- **Primary**: `failing_tests` (count, lower is better) — number of failing tests in `bun test apps/tui/src`
- **Secondary**: `tests_passed` (count) — total passing tests

## How to Run
`./autoresearch.sh` — outputs `METRIC failing_tests=<n>` and `METRIC tests_passed=<n>`.

## Files in Scope
- `apps/tui/src/extensions/built-ins.ts` — factory that creates built-in extensions with env-based provider config
- `apps/tui/src/extensions/built-ins-configured.test.ts` — tests for configured built-in extension wiring
- `apps/tui/src/extensions/demo/index.ts` — demo extension with local/no-API providers
- `apps/tui/src/extensions/interhuman/` — Interhuman extension and safe stub
- `apps/tui/src/extension-api/` — extension registry and loader
- `apps/tui/src/pipeline/` — processing pipeline: import, process, timeline, notes, chat
- `apps/tui/src/tui/` — OpenTUI dashboard model and renderer adapters
- `apps/tui/src/storage/` — file-based meeting store
- `apps/tui/src/domain/` — domain types
- `apps/tui/src/providers/` — provider interfaces and normalization

## Off Limits
- `legacy/` — preserved Swift/OpenOats app, do not delete or modify
- Do not add real API keys to the repo
- Do not call the live Interhuman API unless explicitly asked
- Preserve `process --demo` as local/no-external-API/no-shell-command by default

## Constraints
- TDD: write failing test first, watch it fail, implement smallest fix
- `bun test apps/tui/src` must pass for every kept run
- Tests should express user-visible behavior or stable module contracts
- Do not overfit tests

## Recommended TDD Chunks (Priority Order)
1. **Finish configured built-ins wiring**: make `createBuiltInExtensions` and default runtime use real Interhuman only when key/dependencies are present, otherwise safe stub
2. **Add failure metadata persistence**: store error messages/stages in `meeting.json` or `analysis/processing-log.jsonl` when processing fails
3. **Add finer processing stages**: `extracting_audio`, `transcribing`, `segmenting_video`, `analyzing_social`, `generating_notes` or equivalent progress log
4. **Add real transcription provider adapter seam/client** for one managed provider or a file/mock provider suitable for non-demo testing
5. **Add real LLM provider adapter seam/client** for notes generation and chat, with injected fetch and no committed keys
6. **Add basic chat persistence**: `chat.jsonl`, CLI/TUI command path, and timestamp-cited answers using existing chat prompt builder
7. **Build concrete OpenTUI rendering** around existing dashboard/detail models while keeping terminal-dependent code behind injected seams
8. **Improve meeting detail display** for failed/processing/imported states and missing partial artifacts
9. **Update README** with actual commands, demo workflow, provider env vars, and current limitations
10. **Final cleanup pass**: align storage layout/docs with implementation, remove stale plan claims, ensure all tests/checks pass

## What's Been Tried
- (starting fresh — previous autoresearch state was intentionally deleted)
- Chunk 1 (configured built-ins wiring) may already be partially implemented — see `built-ins-configured.test.ts`
