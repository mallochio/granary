# Granary TypeScript/OpenTUI Rewrite — Handoff Prompt

You are working in the Granary monorepo (`apps/tui/src` is the active app). Legacy Swift/OpenOats is in `legacy/` — **do not delete**.

## What This Is

Terminal-first meeting intelligence: import recordings → transcribe (Mistral Voxtral) → optional Interhuman social clips → timeline + notes → FTS memory + chat (OpenRouter / DeepSeek V4 Flash default).

## Current State (2026-05-23)

- **117 tests** — `bun test apps/tui/src`
- Pipeline hardening phases **1–8** complete (lazy OpenTUI, clip spec, partial social, `--from` resume, timeline/chat paths, ffprobe, TUI screens model, list/config/logs/delete)
- Real providers wired via env; `--demo` for offline

## What's Implemented

| Area | Commands / behavior |
|------|---------------------|
| Import | `granary import <path> [title]` |
| Process | `granary process <id> [--demo] [--from <stage>]` |
| Browse | `granary open [id] [screen]`, `granary list`, `granary logs <id>` |
| Memory | `granary memory search <query>` (FTS5 keyword) |
| Chat | `granary chat`, `granary chat --all` |
| Config | `granary config get/set`, `~/.granary/config.json` |
| Speakers | `granary rename-speaker` / `granary speaker rename` |
| Other | `granary delete`, `granary doctor` |

## What's Next (priority)

See **[docs/roadmap.md](./roadmap.md)**:

1. **Phase A** — Interactive OpenTUI (keyboard nav, live chat, signal badges)
2. **Phase B** — Hybrid memory (embeddings + FTS, better chat/notes context)
3. **Phase C** — Long-meeting scale (clip caps, caching, progress)
4. **Phase D** — External extensions, extra STT providers

## Key Constraints

- TDD; keep tests green
- No API keys in repo
- No live Interhuman without user key + explicit ask
- Preserve `process --demo`

## Key Files

- `docs/roadmap.md` — Product/engineering next steps
- `docs/typescript-opentui-rewrite-plan.md` — Architecture + **Current Implementation State**
- `docs/granary-storage-format.md` — Storage v1.1
- `docs/provider-setup.md` — Env vars
- `apps/tui/src/pipeline/process-meeting.ts` — Pipeline orchestration
- `apps/tui/src/cli/build-runtime.ts` — CLI wiring

## Typical env

```bash
GRANARY_TRANSCRIPTION_PROVIDER=mistral
MISTRAL_API_KEY=...
GRANARY_LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=...
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
GRANARY_SOCIAL_PROVIDER=interhuman   # optional
INTERHUMAN_API_KEY=...
```

## Autoresearch

```bash
git checkout -b cursor/<goal>-2f15
# Primary metric: failing_tests (lower is better)
# Command: bun test apps/tui/src
```
