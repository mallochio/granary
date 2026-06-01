# Granary

Local-first meeting intelligence for macOS: a **background daemon** watches your calendar, the **Granary** menubar prompts Record/Skip per meeting, capture uses the **system mic indicator**, and **`granary chat --tui`** opens on-demand chat across your library.

After you stop recording, Granary **queues processing in the background** (one meeting at a time), shows **status in the menubar** (`Processing…` / `Failed`), and sends a **macOS notification** when notes are ready.

**Release:** [v0.3.0](https://github.com/mallochio/granary/releases/tag/v0.3.0) · [Changelog](CHANGELOG.md) · Spec: [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)

## Why Granary (supercharged Granola)

[Granola](https://www.granola.ai/)-style notes are the baseline: calendar-aware capture, diarized transcript, and structured meeting summaries. Granary adds a local-first pipeline that stays on your Mac and goes further:

| | Granola-shaped core | Granary extras |
|---|---------------------|----------------|
| Capture | Calendar + menubar record/skip | Same, plus `granary record`, snooze, daemon modes |
| Transcript | What was said | Mistral Voxtral diarization (`speaker_a`, `speaker_b`, …) |
| Notes | Summary, decisions, actions | Same sections, plus **social/engagement** from video when enabled |
| Memory | — | **Cross-meeting search** + chat with `[MM:SS]` citations |
| Privacy | — | Artifacts under `~/.granary`; APIs only when you configure keys |
| Cost control | — | `process --dry-run`, audio-only / `social.enabled: false`, resume stages |

Notes treat the **transcript as truth**, Interhuman **video signals as supporting context**, and **past meetings** as optional cross-links — not the other way around.

## How it fits together

Five pieces share one folder per meeting under `~/.granary/meetings/<id>/`:

1. **Capture** — daemon, menubar, or CLI decides when to record.
2. **Storage** — raw media + `analysis/*` artifacts.
3. **Pipeline** — audio → transcript → (optional) social clips → timeline → notes → memory index.
4. **Memory** — SQLite hybrid search across meetings.
5. **Chat** — TUI or CLI Q&A over local artifacts and memory.

```mermaid
flowchart LR
  user[You]
  menubar[Menubar / CLI]
  daemon[Daemon]
  pipeline[Pipeline]
  store["~/.granary"]
  apis[Mistral / Interhuman / OpenRouter]
  chat[Chat + memory search]

  user --> menubar
  menubar --> daemon
  menubar --> pipeline
  daemon --> pipeline
  pipeline --> store
  pipeline --> apis
  store --> chat
  user --> chat
```

**Local by default:** media, transcripts, notes, and `memory.db` stay on disk. Cloud calls only for configured providers (transcription, social clips, LLM notes/chat).

## What happens under the hood

Staged processing (`granary process`) — each stage writes files and log lines you can inspect with `granary logs <id>`:

```mermaid
flowchart TD
  media[Imported or recorded media]
  audio[Extract audio]
  stt[Mistral diarized transcript]
  clips[Plan speaker video clips]
  social[Interhuman per-clip analysis]
  timeline[Synthesize timeline]
  notes[LLM structured notes]
  memory[Index for search / chat]
  done[Processed]

  media --> audio
  audio --> stt
  stt --> clips
  clips --> social
  social --> timeline
  timeline --> notes
  notes --> memory
  memory --> done
```

**Skipped when appropriate:** audio-only meetings, or `social.enabled: false` — stages are logged as skipped in `processing-log.jsonl`, not silently dropped.

**Social clips (video):** transcript turns → merge same-speaker gaps → pad/clamp overlaps → cap at 50 clips by **informativeness** (not just duration) → ffmpeg extracts → Interhuman → signals mapped back to meeting time.

**Outputs** (`analysis/`): `transcript.normalized.json`, `interhuman.raw.jsonl`, `social.normalized.json`, `timeline.json`, `notes.md`, `notes.structured.json`, `processing-log.jsonl`.

## Install

### macOS (recommended)

**One-liner** — downloads the release DMG, installs `Granary.app`, CLI on first launch:

```bash
curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
```

Pin a version: `GRANARY_VERSION=v0.3.0 bash -c 'curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash'`

Or from [GitHub Releases](https://github.com/mallochio/granary/releases): open `Granary-0.3.0.dmg`, drag to Applications, launch once to install `granary` into `~/.local/bin`.

**Calendar (optional):**

```bash
granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
```

Open **Granary.app** — starts the daemon and menubar. Standalone agent: `granary daemon install`.

**Daemon modes** (`daemon.autoRecord` in `~/.granary/config.json`):

- `prompt` (default) — menubar Record/Skip per event
- `on` — auto-record when a conference link starts
- `off` — calendar poll only

**Background processing** (`daemon.autoProcess`, default `true`): after stop, `granary process` runs automatically (queued). Set `false` to process manually.

### Developers

```bash
git clone https://github.com/mallochio/granary.git && cd granary
bun install && bash scripts/install-local.sh
granary version
```

Linux: CLI + daemon from source; menubar is macOS-only today.

## Try it (no API keys) — demo pipeline

Uses built-in **demo** providers — no Mistral, Interhuman, or OpenRouter calls. Good for install smoke tests and UI exploration.

```bash
granary doctor
granary import ./any-short-video.mp4 "Demo meeting"   # any small media file path
granary process <meeting-id> --demo
granary logs <meeting-id>
granary chat --tui
```

If chat replies mention `demo`, you are on the demo LLM — expected until you add real keys below.

## Try it (real providers) — sample video workflow

For a full pipeline (transcript + social + notes), add keys to `~/.granary/.env`:

```bash
cat >> ~/.granary/.env <<'EOF'
GRANARY_TRANSCRIPTION_PROVIDER=mistral
MISTRAL_API_KEY=your_mistral_api_key

GRANARY_SOCIAL_PROVIDER=interhuman
INTERHUMAN_API_KEY=your_interhuman_api_key

GRANARY_LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
EOF

granary doctor
```

**Sample import** — use any short MP4/MOV where people are actually speaking (or the repo’s dev sample if you have it locally):

```bash
# If you maintain a local test asset (e.g. data/video1.mp4 from the Granary dev tree):
MEETING_ID=$(granary import data/video1.mp4 "Zoom sample")

# Otherwise any recording:
MEETING_ID=$(granary import ./meeting.mp4 "My test")

granary process "$MEETING_ID" --dry-run   # preview stages + clip count; no API spend
granary process "$MEETING_ID"
granary logs "$MEETING_ID"
open ~/.granary/meetings/"$MEETING_ID"/analysis/notes.md
```

**Success signals in `granary logs`:** `transcribing` done with segments, `segmenting_video` with `clipCount > 0` (video + social enabled), `analyzing_social` completed, final `processing` with `socialPartial: false`.

**Speaker names** — diarization uses `speaker_a`, `speaker_b`. Rename when you know who spoke, then refresh notes:

```bash
granary rename-speaker "$MEETING_ID" speaker_a "Avery"
granary process "$MEETING_ID" --from notes
```

## Daily use

1. Record from menubar (or `granary record`) — watch the **mic indicator**.
2. Stop — processing starts; menubar shows **(Processing…)** then ready (macOS notification on complete/fail).
3. Ask questions: `granary chat --tui` (toggle all-meetings with `a` or `/all`), or `granary memory search "budget"`.
4. Export: `granary export <id> ./notes.md --format obsidian`

**Resume / save API credits:**

| Command | When |
|---------|------|
| `granary process <id> --dry-run` | Preview plan before spending |
| `granary process <id> --from social` | Transcript OK; fix Interhuman / keys |
| `granary process <id> --from notes` | Regenerate notes after rename |
| `granary memory reindex <id>` | Rebuild search index |

## Configuration

`~/.granary/config.json` (see `granary config set …`):

```json
{
  "daemon": { "calendarIcsUrl": "...", "autoRecord": "prompt", "autoProcess": true },
  "social": { "enabled": true },
  "transcription": { "provider": "mistral" },
  "llm": { "provider": "openrouter", "model": "deepseek/deepseek-v4-flash" },
  "interhuman": { "cropActiveSpeaker": false, "maxParallelUploads": 2 }
}
```

Keys live in `~/.granary/.env`. Shell env overrides the file.

## Commands

| Area | Commands |
|------|----------|
| Status | `granary status`, `granary stop`, `granary skip <event>`, `granary snooze <event>` |
| Library | `import`, `process [--demo\|--dry-run\|--from stage]`, `list`, `delete`, `logs`, `rename-speaker` |
| Chat | `chat --tui`, `chat --all <query>`, `memory search`, `memory reindex` |
| Ops | `export [--format obsidian\|notion\|json\|plain]`, `doctor`, `config get\|set`, `daemon install` |

`granary --help` for the full list.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `(Failed)` in menubar | `granary logs <id>` |
| `clipCount: 0` | Bad/missing transcript timestamps |
| `socialPartial: true` | `processing-log.jsonl` → `process <id> --from social` |
| Missing Interhuman key | `~/.granary/.env` or keychain |
| Audio-only | Social skipped; expected |

```mermaid
flowchart TD
  logs[granary logs id]
  doctor[granary doctor]
  keys{API keys OK?}
  clips{clipCount > 0?}
  social{social failed?}
  fixKeys[Fix ~/.granary/.env]
  fixTx[Check transcript.normalized.json]
  rerun[process id --from social]

  logs --> doctor --> keys
  keys -->|no| fixKeys --> rerun
  keys -->|yes| clips
  clips -->|no| fixTx --> rerun
  clips -->|yes| social
  social -->|yes| rerun
```

## Develop

```bash
bun test src && bun run test:coverage && bun run lint
bun run build:dmg
```

## Todo

- [ ] Merge or close [PR #7](https://github.com/mallochio/granary/pull/7) (TUI polish / headless harness)
- [ ] `granary chat --tui --meeting <id>`
- [ ] Meet-tab detection without calendar
- [ ] Linux menubar
- [ ] Local Whisper / offline STT provider
- [ ] Active-speaker crop polish on gallery recordings
- [ ] Live Notion (or similar) sync beyond file export
