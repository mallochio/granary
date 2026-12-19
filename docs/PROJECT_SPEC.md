# Granary — Project specification

**Version:** 0.3.0 + unreleased removals (spec revision 2026-12-19)
**Canonical doc:** This file is the only document under `docs/`. It is written for a context-wiped LLM or a new human contributor.

---

## 1. Goal and non-goals

### Goal

**Granary** is a **local-first meeting assistant**: a background **daemon** watches calendar ICS feeds and records meeting **audio**, the pipeline produces a diarized transcript, structured notes and a memory index, and `granary memory search` finds things across meetings.

Product metaphor: “supercharged Granola”: calendar-aware capture, timeline-first notes, cross-meeting memory, without cloud lock-in for stored files.

### Removed after v0.3.0

The OpenTUI interface (`granary open`, `granary browse`, `granary chat --tui`), the `granary chat` command, the Interhuman video social-signal analysis, the Swift menubar app (`macos/GranaryMenubar/`) with its DMG/release tooling, and video capture were removed. The `v0.3.0` tag and release contain them. The visual-frame and presentation analysis pipeline was never released; it last exists at commit `06284309` on `main`. The new app in `dictation/` is meant to become the only UI; until it talks to the daemon, recording is driven from the CLI.

### Non-goals (current)

- Hosted SaaS or multi-user sync
- Auto-joining Meet/Zoom as a bot
- Replacing or deleting `legacy/` Swift/OpenOats code
- Detecting ad-hoc Meet tabs without a calendar entry (use `granary record`)
- Video capture or analysis of the video track

---

## 2. Feature scope

### Implemented (default `granary` binary)

| Area | Status | Code / notes |
|------|--------|----------------|
| Import media (MP4/MOV/M4A/MP3/WAV); video files contribute their audio track only | Done | `src/storage/file-meeting-store.ts`, `src/storage/meeting-media.ts` |
| Pipeline: audio extract → STT → timeline → notes → memory index | Done | `src/pipeline/process-meeting.ts` |
| Mistral Voxtral STT (speaker diarization) | Done | `src/providers/transcription/mistral-voxtral-transcription-provider.ts` |
| OpenRouter / demo LLM for notes | Done | `src/providers/llm/` |
| Hybrid memory (FTS5 + local embeddings + MMR) | Done | `src/memory/hybrid-search.ts` |
| Background daemon (calendar polling, audio capture, auto-process) | Done (v0.2) | `src/daemon/`, `granary daemon` |
| Per-meeting record/skip (daemon stays up) | Done | IPC `record` / `skip`; `daemon-state.json` |
| Per-event snooze (default 10m) | Done | IPC `snooze`; daemon checks `snoozeUntil` |
| CLI: import, process, list, delete, doctor, memory search/reindex, rename-speaker, logs, export | Done | `src/cli/granary-runtime.ts` |
| Extension API v2 + built-ins + `examples/` | Done | `src/extension-api/` |
| Tests + ≥80% line coverage gate | Done | `bun test src`, `bun run test:coverage` |

### Deferred

| Feature | Notes |
|---------|--------|
| UI for record/stop/status | New app in `dictation/`; needs wiring to daemon IPC |
| Meet tab detection without calendar | Tier 3+ heuristics |

---

## 3. Repository layout

```
/
  src/
    cli/                  # Entry: index.ts → buildGranaryRuntime; daemon, meet, config commands
    pipeline/             # process-meeting and stages
    storage/              # FileMeetingStore, artifacts
    memory/               # SQLite FTS + hybrid search
    extension-api/        # Extension host, registry, v2 events
    extensions/           # Built-in providers (demo, mistral, openrouter)
    daemon/               # Background agent, IPC server, capture control, agenda, state
    domain/               # Shared types (timeline, transcript, notes)
    providers/            # HTTP clients for external APIs (LLM, transcription)
    config/               # granary-config.ts helpers
    meet-agent/           # Calendar source, capture session, conference-link detection
    notify/               # Processing notifications
    utils/                # ffmpeg/ffprobe helpers, shared utilities
  dictation/              # New app (Blurt-based); separate project
  examples/               # Sample extensions (noop-stt, notion)
  scripts/                # install.sh (CLI binary), install-local.sh, build-granary-binary.sh, smoke-release-binary.sh, check-coverage.ts
  docs/                   # PROJECT_SPEC.md only
  legacy/                 # Historical Swift app (read-only reference)
  .github/workflows/      # ci.yml
```

**Entry point:** `src/cli/index.ts` (`package.json` → `bin.granary`).

**Default runtime:** `buildGranaryRuntime` in `src/cli/granary-runtime.ts` — sole CLI runtime for production and tests.

**Command routing:** `resolveCliRoute` in `src/cli/command-routes.ts` → handlers wired in `index-runtime.ts`.

---

## 4. Architecture

```mermaid
flowchart TB
  subgraph cli [CLI layer]
    index[index.ts]
    granaryRt[granary-runtime.ts]
    router[index-runtime.ts]
    daemonCmd[daemon-commands.ts]
    index --> granaryRt --> router
    index --> daemonCmd
  end

  subgraph daemon [Daemon layer]
    runDaemon[run-daemon.ts]
    ipcServer[ipc-server.ts]
    captureCtrl[capture-control.ts]
    agenda[agenda.ts]
    daemonState[daemon-state.ts]
    daemonCmd --> runDaemon
    daemonCmd -->|Unix socket| ipcServer
    runDaemon --> agenda
    runDaemon --> captureCtrl
    ipcServer --> captureCtrl
    ipcServer --> agenda
    agenda --> daemonState
  end

  subgraph calendar [Calendar]
    calSource[calendar-source.ts]
    confLink[conference-link.ts]
    agenda --> calSource
    calSource --> confLink
  end

  subgraph core [Core]
    store[FileMeetingStore]
    pipeline[process-meeting.ts]
    memory[SqliteMemoryStore + hybrid-search]
    extHost[load-extension-host]
  end

  router --> store
  router --> pipeline
  router --> memory
  router --> extHost
  captureCtrl --> pipeline
  pipeline --> store
  pipeline --> extHost
  pipeline --> memory
```

### Module responsibilities

| Module | Responsibility |
|--------|----------------|
| `src/cli/` | Argument routing, daemon/meet/config commands, doctor, export |
| `src/daemon/` | Background loop, IPC server, capture control, agenda, daemon state |
| `src/pipeline/` | Staged processing, progress log, timeline synthesis, notes |
| `src/storage/` | `GRANARY_HOME/meetings/<id>/` layout, import, artifact I/O |
| `src/memory/` | Index chunks into `memory.db`, hybrid retrieval |
| `src/extension-api/` | Load built-ins + `~/.granary/extensions`, provider registry |
| `src/meet-agent/` | Calendar ICS parse, audio capture session, conference-link detection |
| `src/config/` | `config.json` load/save, typed config schema |

---

## 5. Key user flows

### Flow A — First meeting (demo, no API keys)

```bash
bun install && bun link
export GRANARY_HOME=/tmp/granary-demo
granary import ./sample.wav "Demo"
granary process <id> --demo
granary logs <id>
granary memory search "demo"
```

### Flow B — Production processing

1. Copy repo `.env.example` → `$GRANARY_HOME/.env` with Mistral and OpenRouter keys.
2. `granary doctor` — ffmpeg on PATH, provider keys present.
3. `granary import <path> [title]` → prints meeting UUID.
4. `granary process <id>` — runs full pipeline; failures set `meeting.json` → `lastError`.
5. `granary memory search <query>` — cross-meeting search.
6. `granary logs <id>` — `processing-log.jsonl` + progress summary.
7. `granary export <id> out.md` — markdown bundle.

### Flow C — Recording without a UI

1. `granary daemon run` (or `granary daemon install` on macOS).
2. `granary record [title]` starts audio capture; `granary status` shows daemon state, the active recording and upcoming events.
3. `granary stop` stops capture; the daemon queues `granary process` when `daemon.autoProcess` is true.
4. Calendar events: `granary skip <event-id>`, `granary snooze <event-id> [mins]`, or set `daemon.autoRecord` to `on`.

### Flow D — Failure / resume

- `granary process <id> --from <stage>` resumes after partial progress. Valid stages: `scratch` (default), `transcript`, `notes`. Any other value (including the removed `social`) fails with a message listing these.
- `granary logs <id>` inspects stage status.

---

## 6. Public interfaces

### 6.1 CLI commands (default runtime)

| Command | Purpose |
|---------|---------|
| `granary` | Show daemon status, recording state, upcoming meetings (default) |
| `granary status` | Same as `granary` (explicit) |
| `granary daemon run` | Run daemon in foreground (calendar polling, IPC, capture) |
| `granary daemon install` | Install launchd plist for background daemon (macOS) |
| `granary daemon uninstall` | Remove launchd plist |
| `granary daemon stop` | Gracefully stop running daemon via IPC |
| `granary record [title]` | Start ad-hoc audio recording via daemon IPC |
| `granary stop` | Stop active recording via daemon IPC |
| `granary skip <event-id>` | Skip a calendar event (daemon will not record it) |
| `granary snooze <event-id> [minutes]` | Snooze calendar event (default 10m) |
| `granary import <path> [title]` | Import media; prints meeting id |
| `granary process <id> [--demo] [--dry-run] [--from scratch\|transcript\|notes]` | Run pipeline |
| `granary list` | List meetings (id, status, title) |
| `granary delete <id>` | Remove meeting directory + related data |
| `granary doctor` | Check env, ffmpeg, providers |
| `granary memory search <query>` | Hybrid FTS + embedding search |
| `granary memory reindex <id>` | Rebuild memory rows for one meeting |
| `granary logs <id>` | Print processing log + progress line |
| `granary export <id> <output> [--format obsidian\|notion\|json\|plain]` | Export notes |
| `granary rename-speaker <id> <speaker-id> <label>` | Relabel speaker in artifacts |
| `granary version` | Print package version |
| `granary config get\|set <key> [value]` | Read/write `~/.granary/config.json` |
| `granary meet watch <ics>` / `meet start [title]` / `meet stop` | Calendar watch and in-process audio capture |
| `granary import-ics <file.ics> [media]` | Parse calendar event; optional import |
| `granary open-media <id> [--at HH:MM:SS]` | Play meeting media (ffplay / open) |

### 6.2 Daemon

The background daemon (`src/daemon/run-daemon.ts`) polls a Google Calendar private ICS URL on a configurable interval (default 60s). It exposes a Unix socket IPC at `$GRANARY_HOME/granary.sock`.

**IPC operations** (JSON-line protocol, `src/daemon/ipc-protocol.ts`):

| Op | Request | Response |
|----|---------|----------|
| `agenda` | `{}` | `{ ok, agenda: { recording?, events[] } }` |
| `record` | `{ eventId?, title? }` | `{ ok, meetingId, agenda }` |
| `skip` | `{ eventId }` | `{ ok, agenda }` |
| `snooze` | `{ eventId, minutes? }` | `{ ok, agenda }` |
| `stop` | `{}` | `{ ok, meetingId, agenda }` |
| `shutdown` | `{}` | `{ ok }` |

**Auto-record modes** (`daemon.autoRecord` in config.json):

| Mode | Behavior |
|------|----------|
| `prompt` (default) | Daemon polls calendar but does not auto-start capture; a client (CLI today) must send `record` or `skip` |
| `on` | Daemon auto-starts recording when a conference event enters the lead window |
| `off` | Daemon polls calendar only; no capture |

**Capture lifecycle:** `startMeetingCapture` creates the meeting directory, starts an ffmpeg audio recording (`media/capture.wav`; avfoundation `:0` on macOS, PulseAudio elsewhere), writes `active-capture.json`. `stopMeetingCapture` stops recording, copies it to `media/original.wav`, and queues the pipeline. The daemon auto-stops capture when the event end time is reached.

### 6.3 Pipeline behavior in plain technical language

The pipeline is a deterministic stage machine in `src/pipeline/process-meeting.ts`. For video imports it first extracts `audio.wav` with ffmpeg; audio imports skip that stage. It then transcribes audio, synthesizes timeline events from transcript segments, generates notes with the LLM (using related memory as context), and finally writes memory index rows.

Every stage appends JSON lines into `analysis/processing-log.jsonl`, so operational debugging is mostly log inspection, not guesswork.

Artifacts written by older versions (`social.normalized.json`, `interhuman.raw.jsonl`, `frames.manifest.json`, `presentation.*.json`, `chat.jsonl`, tile/crop JSON, `clips/`) are ignored. When notes are regenerated, only transcript events from an existing `timeline.json` are kept.

### 6.4 Extension API (summary)

- Version: `EXTENSION_API_VERSION = 2` (`src/extension-api/version.ts`)
- Registration: `registerTranscriptionProvider`, `registerLlmProvider`, `registerCommand`, `on`, `registerExporter`
- Built-ins: demo STT/LLM, Mistral, OpenRouter (`src/extensions/built-ins.ts`)
- External: `~/.granary/extensions/*.ts` discovered at runtime
- Hooks: meeting lifecycle events (`src/extension-api/meeting-events.ts`)
- Examples: `examples/noop-stt-extension.ts`, `examples/notion-extension.ts`

---

## 7. Data models and storage

**Root:** `GRANARY_HOME` (default `~/.granary`).

```
~/.granary/
  config.json              # Optional non-secret settings
  memory.db                # SQLite FTS5 + embeddings tables
  daemon-state.json        # Per-event skip/record/done state, lastPollAt
  active-capture.json      # Current recording session metadata (while recording)
  daemon.pid               # PID of running daemon
  granary.sock             # Unix socket for daemon IPC
  meetings/<meeting-id>/
    meeting.json
    capture.json             # Recorded meetings only
    media/original.*, audio.wav
    analysis/
      transcript.normalized.json
      timeline.json
      notes.md
      notes.structured.json
      processing-log.jsonl
```

### meeting.json (`MeetingIndex`)

- `id`, `title`, `status`: `imported` | `processing` | `processed` | `failed`
- `media`: `{ kind: "audio" | "video", originalPath }` (`video` only for imported video files)
- `speakers[]`: `{ id, label, source: "diarization" | "user", confidence? }`
- `lastError?`: `{ message, stage }` cleared on successful re-process

### Timeline events

Canonical types in `src/domain/timeline.ts`: `transcript`, `note`. Produced by `src/pipeline/synthesize-timeline.ts` and the notes stage.

### Processing log

JSONL lines: `{ stage, status: "started"|"completed"|"failed", timestamp, ... }`.
Stages: `processing`, `extracting_audio`, `transcribing`, `synthesizing_timeline`, `generating_notes`, `indexing_memory`.

### Memory invariants

- Index updated after successful process (`src/memory/index-meeting-memory.ts`): transcript segments, the notes document, and note sections
- `granary delete` removes meeting files; memory GC should align (verify when changing delete behavior)
- Hybrid search: FTS + local embedding similarity + MMR dedupe (`src/memory/hybrid-search.ts`)

---

## 8. Configuration and environment

Secrets live in **environment** (or `$GRANARY_HOME/.env`), not in `config.json`.

| Variable | Purpose |
|----------|---------|
| `GRANARY_HOME` | Data directory (default `~/.granary`) |
| `GRANARY_LLM_PROVIDER` | e.g. `openrouter`, `demo` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | LLM (default model: `deepseek/deepseek-v4-flash`) |
| `GRANARY_TRANSCRIPTION_PROVIDER` | e.g. `mistral` |
| `MISTRAL_API_KEY`, `MISTRAL_TRANSCRIPTION_MODEL` | Voxtral STT (`voxtral-mini-latest`) |

Optional `~/.granary/config.json` (`src/config/granary-config.ts`): `transcription.{provider,model}`, `llm.{provider,model,systemPrompt}` (`systemPrompt` is the system prompt for note generation), `daemon.{calendarIcsUrl,leadMinutes,autoRecord,autoProcess,pollIntervalMs,agendaHorizonHours}`. Unknown keys left over from older versions are ignored.

Runtime resolution order for provider secrets on macOS is:
1) process environment, 2) `$GRANARY_HOME/.env`, 3) keychain lookup via `ai.granary`, then `shell-env/<KEY>`, in `src/cli/executable-runtime.ts`.

For reliable local setup, prefer storing provider variables in `~/.granary/.env` even if your interactive shell exports them in `.zshrc`.

Template: repo root `.env.example`.

---

## 9. Build, run, and test

**Install from source:**

```bash
bun install
bash scripts/install-local.sh    # symlinks granary CLI to ~/.local/bin
```

**Standalone binaries:** `bash scripts/build-granary-binary.sh` writes `dist/granary-darwin-arm64`, `dist/granary-darwin-x64`, `dist/granary-linux-x64`; `GRANARY_INSTALL_FROM_DIR=dist bash scripts/install.sh` installs the one for this machine (flags: `--with-daemon`, `--install-ffmpeg`). No binaries are published to GitHub Releases.

**Develop:**

```bash
bun test src                # unit + integration tests
bun run test:coverage       # ≥80% line coverage (scripts/check-coverage.ts)
bun run typecheck
bun run lint
bun run doctor              # shortcut: bun src/cli/index.ts doctor
bun run build:standalone    # dist/granary for this machine
bun run smoke:binary        # compile a darwin-arm64 binary and run version/doctor
```

**Stack:** Bun 1.x, TypeScript 5.x, Biome linter, ffmpeg/ffprobe on PATH for real media.

**CI:** `.github/workflows/ci.yml` (build, lint, shellcheck, test + coverage on Ubuntu; tests + shellcheck on macOS).

---

## 10. Error handling, logging, and operations

- **User-visible errors:** stderr/stdout messages from CLI handlers; `meeting.json` `lastError` on pipeline failure
- **Processing log:** append-only `analysis/processing-log.jsonl`; `granary logs` prints raw log + `formatProcessingProgress(computeProcessingProgress(...))`
- **Demo mode:** `--demo` uses built-in demo providers — no external API calls for STT/LLM
- **Doctor:** checks ffmpeg, API keys, registry provider IDs (`src/cli/doctor.ts`)
- **Privacy:** Local files + SQLite by default; audio and text chunks sent only to configured providers (see §11)

### 10.1 Troubleshooting signals to actions

- `missing MISTRAL_API_KEY` / `missing OPENROUTER_API_KEY` in `granary doctor`: the runtime cannot resolve the key. Confirm `~/.granary/.env` or keychain entry and rerun doctor.
- `transcribing` completed with `segmentCount: 0`: check `transcript.normalized.json` and the source audio before reprocessing.
- `Granary daemon is not running`: start it with `granary daemon run` or `granary daemon install`.

---

## 11. Privacy and external APIs

Data stays under `GRANARY_HOME` unless you call providers:

1. **Mistral** — `audio.wav` uploaded for diarized transcript
2. **OpenRouter** — transcript text and memory snippets in the notes prompt

No automatic cloud backup of `memory.db` or meeting folders.

---

## 12. Open questions and assumptions

- **Memory delete:** `deleteMeeting` removes FTS rows and `memory_documents` for the meeting id.
- **Legacy memory rows:** `memory.db` files built by older versions can still hold rows of kind `social_signal`; they stay searchable until the meeting is deleted. `granary memory reindex <id>` upserts current rows but does not delete old ones.

---

## 13. History

Milestones up to v0.3.0 (default CLI coherence, cross-meeting chat, distribution, meet capture, daemon) are recorded in [CHANGELOG.md](../CHANGELOG.md); the code is at the `v0.3.0` tag.

---

## 14. Quick reference — important paths

| Path | Role |
|------|------|
| `src/cli/index.ts` | CLI entry |
| `src/cli/granary-runtime.ts` | Sole command runtime (production + tests) |
| `src/cli/command-routes.ts` | Declarative CLI command router |
| `src/cli/format-memory-search.ts` | Memory search output formatting |
| `src/cli/daemon-commands.ts` | daemon install/run/stop/status CLI |
| `src/daemon/run-daemon.ts` | Main daemon loop, calendar tick |
| `src/daemon/resolve-tick-action.ts` | Pure daemon tick action resolver |
| `src/daemon/ipc-server.ts` | Unix socket IPC server |
| `src/daemon/ipc-protocol.ts` | IPC request/response types and parsing |
| `src/daemon/capture-control.ts` | Start/stop capture + auto-process |
| `src/daemon/agenda.ts` | Build agenda for IPC clients and `granary status` |
| `src/daemon/daemon-state.ts` | Persisted daemon state |
| `src/pipeline/process-meeting.ts` | Pipeline orchestration |
| `src/storage/file-meeting-store.ts` | Persistence |
| `src/memory/hybrid-search.ts` | Cross-meeting retrieval |
| `src/extension-api/load-extension-host.ts` | Extension loading |

---

*End of specification.*
