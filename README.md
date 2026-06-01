# Granary

Local-first meeting intelligence for macOS: calendar-aware capture, diarized transcription, optional video/social analysis, structured notes, and cross-meeting chat. Data stays under `~/.granary` unless you configure external providers (Mistral, Interhuman, OpenRouter).

**Release:** [v0.3.0](https://github.com/mallochio/granary/releases/tag/v0.3.0) · [Changelog](CHANGELOG.md) · Deep dive: [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
# pin: GRANARY_VERSION=v0.3.0 bash -c 'curl -fsSL ... | bash'
```

Opens `Granary.app` (menubar + embedded CLI). First launch installs `granary` to `~/.local/bin`.

```bash
granary config set daemon.calendarIcsUrl "<google-calendar-private-ics-url>"
granary doctor
```

**Developers:** `bun install && bash scripts/install-local.sh`

## Daily workflow

1. **Record** — menubar Record/Skip, or `granary record` / calendar auto-record (`daemon.autoRecord`: `prompt` | `on` | `off`).
2. **Process** — runs in background after stop when `daemon.autoProcess` is true (default); menubar shows `(Processing…)` / `(Failed)`.
3. **Use** — `granary chat --tui`, `granary memory search`, or open `~/.granary/meetings/<id>/analysis/notes.md`.

```bash
# Import + process (real providers — see ~/.granary/.env below)
MEETING_ID=$(granary import ./meeting.mp4 "Team sync")
granary process "$MEETING_ID" --dry-run   # preview stages / clip count, no API calls
granary process "$MEETING_ID"
granary logs "$MEETING_ID"
granary chat --tui
```

**Demo (no API keys):** `granary import ./meeting.mp4 "Demo" && granary process <id> --demo`

### Provider env (`~/.granary/.env`)

```bash
GRANARY_TRANSCRIPTION_PROVIDER=mistral
MISTRAL_API_KEY=...

GRANARY_SOCIAL_PROVIDER=interhuman   # video meetings only; skip with social.enabled=false
INTERHUMAN_API_KEY=...

GRANARY_LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=...
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
```

### Useful follow-ups

```bash
granary rename-speaker <id> speaker_a "Avery"   # re-indexes memory when processed
granary process <id> --from notes               # after rename
granary process <id> --from social              # re-run Interhuman only
granary export <id> ./notes.md --format obsidian
granary memory reindex <id>
granary config set daemon.autoProcess false     # manual process only
```

Artifacts: `~/.granary/meetings/<id>/analysis/` — `transcript.normalized.json`, `notes.md`, `notes.structured.json`, `processing-log.jsonl`.

## Config snippets (`~/.granary/config.json`)

```json
{
  "daemon": { "calendarIcsUrl": "...", "autoRecord": "prompt", "autoProcess": true },
  "social": { "enabled": true },
  "llm": { "provider": "openrouter", "model": "deepseek/deepseek-v4-flash" }
}
```

Optional gallery-tile cropping for Interhuman: set `interhuman.cropActiveSpeaker: true` (see [PROJECT_SPEC](docs/PROJECT_SPEC.md)).

## Commands

| Area | Commands |
|------|----------|
| Status | `granary status`, `granary stop`, `granary skip <event>`, `granary snooze <event>` |
| Library | `import`, `process [--demo\|--dry-run\|--from stage]`, `list`, `delete`, `logs` |
| Chat | `chat --tui`, `chat --all <query>`, `memory search`, `memory reindex` |
| Ops | `export [--format obsidian\|notion\|json\|plain]`, `doctor`, `config get\|set`, `daemon install` |

Run `granary --help` for the full list.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `(Failed)` in menubar / no notes | `granary logs <id>`; macOS also notifies on failure |
| `clipCount: 0` | Transcript lacks timestamps — check `transcript.normalized.json` |
| `socialPartial: true` | Per-clip errors in `processing-log.jsonl` — fix keys, `process <id> --from social` |
| `warn INTERHUMAN_API_KEY` | Add key to `~/.granary/.env` or macOS keychain |
| Audio-only meeting | Social skipped by design; set `social.enabled: false` to skip explicitly on video |

## Develop

```bash
bun test src && bun run test:coverage && bun run lint
bun run build:dmg   # macOS
```

## Todo

Roadmap items not in v0.3.0. PRs welcome.

- [ ] Merge or close [PR #7](https://github.com/mallochio/granary/pull/7) (TUI polish / headless harness)
- [ ] `granary chat --tui --meeting <id>` — meeting-scoped chat without legacy `browse`
- [ ] Meet-tab detection without a calendar entry (ad-hoc browser calls)
- [ ] Linux menubar (daemon + CLI already usable on Linux via source install)
- [ ] Local Whisper (or other) transcription provider — offline / lower-cost STT
- [ ] Polish active-speaker crop defaults and validation on gallery recordings
- [ ] Live export integrations (Notion API, etc.) beyond file export
- [ ] Delete stale `cursor/*-43f2` remote branches (content already on `main`)
