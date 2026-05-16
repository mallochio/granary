# Autoresearch: Production Provider Readiness

## Objective
Implement Phase 1 of the Granary production readiness blueprint. This means creating a clean `.env.example`, expanding the `doctor` command to check for required API keys, and implementing real production providers for LLM (OpenRouter) and Transcription (AssemblyAI or Deepgram), using mocked HTTP tests to ensure they work without live API calls in CI.

## Metrics
- **Primary**: failing_tests (count, lower is better) — TDD metric. Will bounce up when a failing test is written, and drop back to 0 when implemented.
- **Secondary**: tests_passed — tracks overall progress and prevents regressions.

## How to Run
`./autoresearch.sh` — parses `bun test apps/tui/src` output and prints metrics.

## Files in Scope
- `apps/tui/src/cli/doctor.ts` & `.test.ts`
- `apps/tui/src/cli/provider-config.ts` & `.test.ts`
- `apps/tui/src/providers/llm/openrouter-llm-provider.ts` & `.test.ts`
- `apps/tui/src/providers/transcription/assemblyai-transcription-provider.ts` & `.test.ts`
- `apps/tui/src/extensions/built-ins-configured.ts` (to inject the new providers when keys are present)
- `.env.example` (new file)
- `docs/provider-setup.md` (new file)

## Off Limits
- Live API calls in tests (use mock fetch).
- `legacy/` directory.

## Constraints
- **TDD Workflow**: Write the failing test first, see it fail (`failing_tests` > 0), then implement the smallest fix to make it pass (`failing_tests` = 0).
- Keep code minimal, clean, and extensible.
- No real secrets committed to the repo.

## What's Been Tried
- Baseline: 80 tests passing, 0 failing.
- Next step: Create `.env.example` and update provider config to recognize new API keys (`OPENROUTER_API_KEY`, `ASSEMBLYAI_API_KEY`).
