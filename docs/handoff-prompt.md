# Granary TypeScript/OpenTUI Rewrite — Handoff Prompt

You are working in `/Users/sid/Projects/granary` on `main` branch.

## What This Is

Granary is a terminal-first meeting intelligence app. It imports meeting recordings, transcribes with speaker diarization, analyzes social signals via Interhuman, generates notes, and supports chat — all from a TUI built with OpenTUI + Bun + TypeScript.

The legacy Swift/OpenOats app is preserved in `legacy/` (do not delete).

## Current State

- **71 tests passing**, 0 failing (`bun test apps/tui/src`)
- All docs updated and aligned with implementation
- Autoresearch files cleared (ready for fresh session if needed)

## What's Implemented

- CLI: `granary import`, `granary process --demo`, `granary open`, `granary doctor`
- Processing pipeline with stage tracking and failure metadata
- Speaker clip planning with merge gaps and padding
- Social signal analysis with timestamp remapping
- Timeline synthesis with social signal badges
- Notes generation and chat persistence (`chat.jsonl`)
- Meeting detail model supporting all states (processed/failed/processing/imported)
- Provider seams: demo, file-backed transcription, fetch-based LLM, Interhuman stub
- Extension registry with built-in extensions

## What's Left (in priority order)

1. **OpenTUI rendering** — Wire up actual terminal UI around existing models
2. **Real transcription provider** — AssemblyAI, Deepgram, or similar
3. **Real LLM provider** — OpenRouter, Anthropic, OpenAI
4. **Real Interhuman client** — When API key provided
5. **CLI updates** — Chat persistence, processing log viewing, etc.

## Key Constraints

- TDD: write failing test first, then implement
- Keep `bun test apps/tui/src` passing
- No real API keys in repo
- No live API calls without explicit approval
- Preserve `process --demo` as no-external-API path

## Key Files

- `docs/typescript-opentui-rewrite-plan.md` — Full architecture and plan (read "Current Implementation State" section)
- `docs/granary-storage-format.md` — JSON storage format documentation
- `apps/tui/src/` — Main TypeScript application
- `apps/tui/src/pipeline/` — Processing pipeline
- `apps/tui/src/tui/` — TUI models and rendering
- `apps/tui/src/providers/` — Provider interfaces

## To Start Fresh Autoresearch

```bash
git checkout -b autoresearch/<goal>-<date>
# Read docs/typescript-opentui-rewrite-plan.md
# Create autoresearch.md, autoresearch.sh, autoresearch.checks.sh
# Primary metric: failing_tests (lower is better)
# Secondary metric: tests_passed
# Command: bun test apps/tui/src
```
