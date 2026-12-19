# Granary — Project specification

**Version:** 0.3.0 (spec revision 2026-06-01)
**Canonical doc:** This file is the only document under `docs/`. It is written for a context-wiped LLM or a new human contributor.

---

## 1. Goal and non-goals

### Goal

**Granary** is a **local-first meeting assistant**: a background **daemon** watches calendar ICS feeds, a minimal **macOS menubar** prompts Record/Skip per meeting, capture uses the **system mic indicator**, the pipeline produces transcript/notes/memory, and **`granary chat --tui`** opens OpenTUI chat on demand.

Product metaphor: “supercharged Granola” — calendar-aware capture, timeline-first notes, cross-meeting memory — without cloud lock-in for stored files.

### Non-goals (current)

- Hosted SaaS or multi-user sync
- Full desktop meeting browser as the **default** UX (`granary browse` remains optional)
- Auto-joining Meet/Zoom as a bot
- Replacing or deleting `legacy/` Swift/OpenOats code
- Detecting ad-hoc Meet tabs without a calendar entry (use menubar ad hoc record or `granary record`)

---

## 2. Feature scope

### Implemented (default `granary` binary)

| Area | Status | Code / notes |
|------|--------|----------------|
| Import media (MP4/MOV/M4A/MP3/WAV) | Done | `src/storage/file-meeting-store.ts` |
| Pipeline: audio extract → STT → clips → social → timeline → notes → memory index | Done | `src/pipeline/process-meeting.ts` |
| Mistral Voxtral STT (speaker diarization) | Done | `src/providers/transcription/mistral-voxtral-transcription-provider.ts` |
| Interhuman social (optional, partial failure tolerated) | Done | `src/extensions/interhuman/` |
| OpenRouter / demo LLM for notes + chat | Done | `src/providers/llm/` |
| Hybrid memory (FTS5 + local embeddings + MMR) | Done | `src/memory/hybrid-search.ts` |
| Background daemon + menubar | Done (v0.2) | `src/daemon/`, `macos/GranaryMenubar/`, `granary daemon` |
| Chat-only OpenTUI on demand | Done | `src/tui/chat-opentui.ts`, `granary chat --tui` |
| Per-meeting Record/Skip (daemon stays up) | Done | IPC `skip` / menubar; `daemon-state.json` |
| Per-event snooze (default 10m) | Done | IPC `snooze` / menubar; daemon checks `snoozeUntil` |
| Legacy full meeting TUI | Done | `granary browse` / `granary open` |
| CLI: import, process, list, delete, doctor, memory search, rename-speaker | Done | `src/cli/granary-runtime.ts` |
| CLI: **chat**, **chat --all**, **logs**, **export** | Done (M1) | Same runtime; routed in `src/cli/index-runtime.ts` |
| Extension API v2 + built-ins + `examples/` | Done | `src/extension-api/` |
| Tests + ≥80% line coverage gate | Done | `bun test src`, `bun run test:coverage` |

### Deferred

| Feature | Notes |
|---------|--------|
| Meet tab detection without calendar | Tier 3+ heuristics |
| Linux menubar | Daemon + CLI work; menubar macOS-only |
| Active-speaker tile cropping for social analysis | In progress on `feat/active-speaker-cropping`; feature-flagged sampled-frame tile detection writes tile/crop artifacts and falls back to full-frame windows when confidence is low |

---

## 3. Repository layout

```
/
  src/
    cli/                  # Entry: index.ts → buildGranaryRuntime; daemon, meet, config commands
    tui/                  # OpenTUI shells, chat-opentui, view models
    pipeline/             # process-meeting and stages
    storage/              # FileMeetingStore, artifacts
    memory/               # SQLite FTS + hybrid search
    extension-api/        # Extension host, registry, v2 events
    extensions/           # Built-in providers (demo, mistral, openrouter, interhuman)
    daemon/               # Background agent, IPC server, capture control, agenda, state
    domain/               # Shared types (timeline, transcript, notes)
    providers/            # HTTP clients for external APIs (LLM, transcription, interhuman)
    config/               # granary-config.ts helpers
    meet-agent/           # Calendar source, capture session, conference-link detection
    recording/            # ffmpeg recording provider
    utils/                # ffprobe runner, shared utilities
  macos/GranaryMenubar/   # Swift menubar app with embedded CLI binary, wheat icon
  examples/               # Sample extensions (noop-stt, notion)
  scripts/                # install.sh, install-local.sh, build-release.sh, DMG/menubar build
  docs/                   # PROJECT_SPEC.md only
  legacy/                 # Historical Swift app (read-only reference)
  .github/workflows/      # ci.yml, release.yml (DMG release)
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
    daemonCmd --> ipcServer
    runDaemon --> agenda
    runDaemon --> captureCtrl
    ipcServer --> captureCtrl
    ipcServer --> agenda
    agenda --> daemonState
  end

  subgraph menubar [macOS menubar]
    swift[GranaryMenubar/main.swift]
    swift -->|Unix socket| ipcServer
  end

  subgraph calendar [Calendar]
    calSource[calendar-source.ts]
    confLink[conference-link.ts]
    agenda --> calSource
    calSource --> confLink
  end

  subgraph ui [TUI layer]
    opentui[opentui-interactive.ts]
    richShell[rich-opentui-shell.ts]
    chatTui[chat-opentui.ts]
    granaryRt --> opentui --> richShell
    router --> chatTui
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
| `src/tui/` | OpenTUI rendering, chat-opentui REPL, keyboard model |
| `src/pipeline/` | Staged processing, progress log, timeline synthesis, notes |
| `src/storage/` | `GRANARY_HOME/meetings/<id>/` layout, import, artifact I/O |
| `src/memory/` | Index chunks into `memory.db`, hybrid retrieval |
| `src/extension-api/` | Load built-ins + `~/.granary/extensions`, provider registry |
| `src/meet-agent/` | Calendar ICS parse, capture session, conference-link detection |
| `src/config/` | `config.json` load/save, typed config schema |
| `macos/GranaryMenubar/` | macOS menubar app, Unix socket IPC client to daemon |

---

## 5. Key user flows

### Flow A — First meeting (demo, no API keys)

```bash
bun install && bun link
export GRANARY_HOME=/tmp/granary-demo
granary import ./sample.mp4 "Demo"
granary process <id> --demo
granary open <id>          # Legacy TTY → OpenTUI; else plain text
granary chat --tui         # On-demand chat REPL
```

### Flow B — Production processing

1. Copy repo `.env.example` → `$GRANARY_HOME/.env` with Mistral, OpenRouter, optional Interhuman keys.
2. `granary doctor` — ffmpeg on PATH, provider keys present.
3. `granary import <path> [title]` → prints meeting UUID.
4. `granary process <id>` — runs full pipeline; failures set `meeting.json` → `lastError`.
5. `granary open <id>` or `granary` — browse in TUI.
6. `granary memory search <query>` or `granary chat --all <query>` — cross-meeting Q&A.
7. `granary chat <id> <query>` — per-meeting Q&A (appends `chat.jsonl`).
8. `granary logs <id>` — `processing-log.jsonl` + progress summary.
9. `granary export <id> out.md` — markdown bundle.

### Flow C — Failure / resume

- `granary process <id> --from <stage>` resumes after partial progress (see pipeline stages).
- `granary logs <id>` inspects stage status.

### Flow D — Verify Interhuman on your own recording

1. Put real provider keys in `~/.granary/.env` (`MISTRAL_API_KEY`, `OPENROUTER_API_KEY`, optional `INTERHUMAN_API_KEY`) and set `GRANARY_SOCIAL_PROVIDER=interhuman`.
2. Run `granary doctor` and confirm `ok INTERHUMAN_API_KEY` when testing social analysis.
3. Import and process without `--demo`: `granary import <path>` then `granary process <id>`.
4. Inspect `granary logs <id>` and verify `segmenting_video` has `clipCount > 0` and `analyzing_social` has `completed` events.
5. Verify artifacts in `~/.granary/meetings/<id>/analysis/`: `interhuman.raw.jsonl`, `social.normalized.json`, and `processing-log.jsonl`.
6. If keys or social config change, rerun from social with `granary process <id> --from social`.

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
| `granary record [title]` | Start ad-hoc recording via daemon IPC |
| `granary stop` | Stop active recording via daemon IPC |
| `granary skip <event-id>` | Skip a calendar event (daemon will not record it) |
| `granary snooze <event-id> [minutes]` | Snooze calendar event (default 10m; daemon re-prompts after snooze) |
| `granary chat --tui` | OpenTUI chat-only REPL (per-meeting or `/all` cross-meeting) |
| `granary chat <id> <query>` | Per-meeting LLM Q&A (one-shot) |
| `granary chat --all <query>` | Cross-meeting LLM Q&A via memory retrieval |
| `granary import <path> [title]` | Import media; prints meeting id |
| `granary process <id> [--demo] [--from <stage>]` | Run pipeline |
| `granary list` | List meetings (id, status, title) |
| `granary delete <id>` | Remove meeting directory + related data |
| `granary doctor` | Check env, ffmpeg, providers |
| `granary memory search <query>` | Hybrid FTS + embedding search |
| `granary logs <id>` | Print processing log + progress line |
| `granary export <id> <output.md>` | Export markdown bundle |
| `granary rename-speaker <id> <speaker-id> <label>` | Relabel speaker in artifacts |
| `granary version` | Print package version |
| `granary config get\|set <key> [value]` | Read/write `~/.granary/config.json` |
| `granary meet watch <ics>` / `meet start` / `meet stop` | Calendar watch and macOS capture |
| `granary import-ics <file.ics> [media]` | Parse calendar event; optional import |
| `granary open-media <id> [--at HH:MM:SS]` | Play meeting media (ffplay / open) |
| `granary browse` / `granary open [id]` | Legacy full meeting TUI (optional) |


### 6.2 TUI

#### Legacy meeting browser (OpenTUI, requires TTY)

Theme: warm “grain ledger” (`src/tui/granary-tui-theme.ts`). Shell: `RichTuiShell` (`src/tui/rich-opentui-shell.ts`).

**Library:** Select list — click or ↑↓, **Enter** to open, **q** quit.

**Meeting:**

| Input | Action |
|-------|--------|
| **1–6** or **t / n / s / c / ?** | Screens: overview, transcript, social, notes, chat, help |
| **Tab** | Next screen |
| **j / k** | Scroll |
| **b** | Back to library |
| **q** | Quit |

**Chat tab:** type in input bar, **Enter** — per-meeting Q&A uses transcript + notes (LLM required). Cross-meeting Q&A matches `granary chat --all`:

| Input | Action |
|-------|--------|
| **a** (chat tab, input not focused) | Toggle scope: *This meeting* ↔ *All meetings* |
| `/all <query>` in input bar | One-shot cross-meeting question (strips prefix) |
| Scope *All meetings* + Enter | Hybrid memory search → LLM; assistant reply may list **Sources** (top memory snippets) |

Shared logic: `src/cli/run-granary-chat.ts`.

#### Chat-only TUI (`granary chat --tui`)

On-demand OpenTUI chat REPL, launched independently of the meeting browser. Scope defaults to "all meetings" when no meeting ID is given, or "meeting" when one is. Supports `a` scope toggle, `/all` prefix, and `q` to quit. Source: `src/tui/chat-opentui.ts`.

### 6.3 Daemon and menubar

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
| `prompt` (default) | Daemon polls calendar but does not auto-start capture; menubar prompts per event |
| `on` | Daemon auto-starts recording when a conference event enters the lead window |
| `off` | Daemon polls calendar only; no capture or prompts |

**Granary.app** (`macos/GranaryMenubar/main.swift`): Minimal macOS menubar with a custom wheat icon. Polls daemon IPC every 30s for agenda. Shows upcoming meetings with Record/Skip/Snooze per event, Stop, Ad hoc record, Open chat (launches `granary chat --tui` in Terminal), and Quit (sends `shutdown` IPC, terminates app). On first launch, auto-installs the `granary` CLI binary to `~/.local/bin` from the embedded resource. DMG includes a styled drag-to-Applications background. Build via `bun run build:menubar` or `bun run build:dmg`. 

**Capture lifecycle:** `startMeetingCapture` creates meeting directory, starts ffmpeg recording session, writes `active-capture.json`. `stopMeetingCapture` stops recording, finalizes media, auto-runs pipeline. Daemon auto-stops capture when event end time is reached.

### 6.5 Pipeline behavior in plain technical language

The pipeline is a deterministic stage machine in `src/pipeline/process-meeting.ts`. It first extracts `audio.wav`, then transcribes audio, then builds speaker-focused video clips from transcript timestamps, then uploads clips to Interhuman when social analysis is enabled, then synthesizes timeline events, then generates notes, and finally writes memory index rows.

Every stage appends JSON lines into `analysis/processing-log.jsonl`, so operational debugging is mostly log inspection, not guesswork.

Interhuman is driven by clip planning. If transcript timestamps are missing or zero-length, clip planning can produce `clipCount: 0`, and no Interhuman calls are made. In that case processing can still complete, but social output will be empty.

On `feat/active-speaker-cropping`, the social stage can optionally create crop plans before Interhuman upload. When `interhuman.cropActiveSpeaker` is enabled, `processMeeting` runs `detecting_tiles`, `tracking_tiles`, and `assigning_speaker_tiles` before `analyzing_social`. Tile detection samples PPM frames with ffmpeg, detects common side-by-side, 2x2, and 3x3 gallery gutters, tracks rectangles by IoU, and assigns speakers using active-speaker border cues or per-tile motion energy. Confident crop plans add an ffmpeg crop rectangle to the clip extraction command; low-confidence or ambiguous plans keep the existing full-frame extraction path.

### 6.4 Extension API (summary)

- Version: `EXTENSION_API_VERSION = 2` (`src/extension-api/version.ts`)
- Built-ins: demo STT/LLM, Mistral, OpenRouter, Interhuman (`src/extensions/built-ins.ts`)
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
  granary.sock              # Unix socket for daemon IPC
  meetings/<meeting-id>/
    meeting.json
    media/original.*, audio.wav
    analysis/
      transcript.normalized.json
      social.normalized.json
      timeline.json
      frames.manifest.json
      frames/<frame-id>.jpg
      notes.md
      processing-log.jsonl
      interhuman.raw.jsonl
      tile-tracks.json                  # Active-speaker crop branch, optional
      speaker-tile-assignments.json     # Active-speaker crop branch, optional
      crop-plans.json                   # Active-speaker crop branch, optional
      clips/<clip-id>.mp4
    chat.jsonl               # At meeting root
```

### meeting.json (`MeetingIndex`)

- `id`, `title`, `status`: `imported` | `processing` | `processed` | `failed`
- `speakers[]`: `{ id, label, source: "diarization" | "user", confidence? }`
- `lastError?`: `{ message, stage }` cleared on successful re-process
- `socialAnalysisPartial?`: true when some Interhuman clips failed

### Timeline events

Canonical types in `src/domain/timeline.ts`: `transcript`, `social_signal`, `note`, `chat_answer`. Produced by `src/pipeline/synthesize-timeline.ts`.

### Processing log

JSONL lines: `{ stage, status: "started"|"completed"|"failed", timestamp, ... }`.  
Stages include: `processing`, `extracting_audio`, `transcribing`, `segmenting_video`, `analyzing_social`, `synthesizing_timeline`, `generating_notes`.

### Memory invariants

- Index updated after successful process (`src/memory/index-meeting-memory.ts`)
- `granary delete` removes meeting files; memory GC should align (verify when changing delete behavior)
- Hybrid search: FTS + local embedding similarity + MMR dedupe (`src/memory/hybrid-search.ts`)

### Clip planning defaults

- Merge same-speaker gaps &lt; 750 ms; padding 500 ms; min 3 s; max 120 s; max 50 clips per meeting
- Clip ID: `{speakerId}_{startMs}_{endMs}` zero-padded
- Active-speaker cropping is opt-in via `interhuman.cropActiveSpeaker`; sampled-frame artifacts are `tile-tracks.json`, `speaker-tile-assignments.json`, and `crop-plans.json`

---

## 8. Configuration and environment

Secrets live in **environment** (or `$GRANARY_HOME/.env`), not in `config.json`.

| Variable | Purpose |
|----------|---------|
| `GRANARY_HOME` | Data directory (default `~/.granary`) |
| `GRANARY_LLM_PROVIDER` | e.g. `openrouter`, `demo` |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | LLM (default model: `deepseek/deepseek-v4-flash`) |
| `GRANARY_TRANSCRIPTION_PROVIDER` | e.g. `mistral` |
| `MISTRAL_API_KEY`, `MISTRAL_TRANSCRIPTION_MODEL` | Voxtral STT (`voxtral-mini-transcribe-3`) |
| `GRANARY_SOCIAL_PROVIDER` | e.g. `interhuman` (optional) |
| `INTERHUMAN_API_KEY` | Social clip analysis |

Optional `~/.granary/config.json` — transcription/LLM model IDs, Interhuman concurrency and clip bounds (`src/config/granary-config.ts`).

Active-speaker crop branch config under `interhuman`:
- `cropActiveSpeaker`: boolean, default false
- `tileConfidenceThreshold`: number, default 0.65
- `tileSampleFps`: number, default 1
- `cropPaddingPx`: number, default 8

Runtime resolution order for provider secrets on macOS is:
1) process environment, 2) `$GRANARY_HOME/.env`, 3) keychain lookup via `ai.granary`, with shell-env fallback for Interhuman (`shell-env/INTERHUMAN_API_KEY` and legacy `shell-env/CINTERHUMAN_API_KEY`) in `src/cli/executable-runtime.ts`.

For reliable local setup, prefer storing provider variables in `~/.granary/.env` even if your interactive shell exports them in `.zshrc`.

Template: repo root `.env.example`.

---

## 9. Build, run, and test

**Install (releases):**

**macOS (DMG — primary):**

Download `Granary-*.dmg` from [GitHub Releases](https://github.com/mallochio/granary/releases), open it, drag **Granary.app** to Applications. First launch auto-installs `granary` CLI to `~/.local/bin`.

**One-liner (macOS):**

```bash
curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
```

macOS: downloads DMG, installs app, CLI auto-installed on first launch.
Linux: source install only for now.

See [`scripts/install.sh`](../scripts/install.sh) for flags (`--with-daemon`, `--install-ffmpeg`, `GRANARY_VERSION`, local `GRANARY_INSTALL_FROM_DIR` for CI).

**Develop from source:**

```bash
bun install
bash scripts/install-local.sh    # symlinks granary CLI to ~/.local/bin

bun test src                # unit + integration tests
bun run test:coverage       # ≥80% line coverage (scripts/check-coverage.ts)
bun run typecheck
bun run lint
bun run doctor              # shortcut: bun src/cli/index.ts doctor
bun run build:dmg           # build Granary.app + DMG (macOS)
```

**Stack:** Bun 1.x, TypeScript 5.x, `@opentui/core`, Biome linter, ffmpeg/ffprobe on PATH for real media.

**CI:** `.github/workflows/ci.yml` (lint, test, coverage, menubar compile check on macOS), `.github/workflows/release.yml` (tag `v*` → DMG release).

---

## 10. Error handling, logging, and operations

- **User-visible errors:** stderr/stdout messages from CLI handlers; `meeting.json` `lastError` on pipeline failure
- **Processing log:** append-only `analysis/processing-log.jsonl`; `granary logs` prints raw log + `formatProcessingProgress(computeProcessingProgress(...))`
- **Partial social:** `socialAnalysisPartial` on index; failed clips skipped in raw JSONL
- **Demo mode:** `--demo` uses built-in demo providers — no external API calls for STT/LLM
- **Doctor:** checks ffmpeg, API keys, registry provider IDs (`src/cli/doctor.ts`)
- **Privacy:** Local files + SQLite by default; audio/clips/text chunks sent only to configured providers (see §11)

### 10.1 Troubleshooting signals to actions

- `warn INTERHUMAN_API_KEY` in `granary doctor`: runtime cannot resolve the Interhuman key. Confirm `~/.granary/.env` or keychain entry and rerun doctor.
- `segmenting_video` with `clipCount: 0`: transcript has no usable timing windows; Interhuman stage is skipped because there are no clips to upload.
- `analyzing_social` contains `failed` records: clip-level provider failures occurred. Inspect `analysis/processing-log.jsonl` and rerun from social after fix: `granary process <id> --from social`.
- `socialPartial: true` in final `processing` record: at least one clip failed; check whether `interhuman.raw.jsonl` has partial responses and whether `social.normalized.json` is incomplete.
- Processing completes but social is empty: verify `transcript.normalized.json`, `interhuman.raw.jsonl`, and `social.normalized.json` together before reprocessing.

---

## 11. Privacy and external APIs

Data stays under `GRANARY_HOME` unless you call providers:

1. **Mistral** — `audio.wav` uploaded for diarized transcript  
2. **Interhuman** — speaker MP4 clips (optional)  
3. **OpenRouter** — timeline text, memory snippets, chat prompts for notes/replies  

No automatic cloud backup of `memory.db` or meeting folders.

---

## 12. Open questions and assumptions

- **“Feature complete”** for v0.2 means: daemon + menubar + chat TUI + snooze with default CLI parity — not full meet-agent or desktop distribution polish.
- **Flaky test:** `process-meeting-raw-social-append` may flake under parallel `bun test`; marked `test.serial` where needed.
- **Memory delete:** `deleteMeeting` removes FTS rows and `memory_documents` for the meeting id.
- **Linux OpenTUI:** optional platform-specific `@opentui/core-linux-x64` for CI smoke renders.

---

## 13. Feature-completion plan (roadmap)

### Milestone 1 — Default CLI coherence ✅ **DONE**

**Definition:** `granary chat`, `granary chat --all`, `granary logs`, `granary export` work in the shipped runtime.

| Task | Status |
|------|--------|
| Implement handlers in `granary-runtime.ts` | Done |
| Wire routes in `index-runtime.ts` | Done |
| Tests in `granary-runtime-cli.test.ts` | Done |

**Suggested tests:** `bun test src/cli/granary-runtime-cli.test.ts`

**Files touched:** `src/cli/granary-runtime.ts`, `src/cli/index.ts`, `src/cli/index-runtime.ts`, tests updating `buildGranaryRuntime`.

---

### Milestone 2 — TUI cross-meeting intelligence ✅ **DONE**

**Definition:** From TUI Chat tab, user can ask across all indexed meetings with same quality as `granary chat --all`.

| Task | Status |
|------|--------|
| T2.1 “All meetings” mode (`a` toggle, `/all` prefix) in OpenTUI chat | Done |
| T2.2 Reuse `hybridMemorySearch` + `buildMemoryChatPrompt` via `run-granary-chat.ts` | Done |
| T2.3 Sources line under assistant replies | Done |

**Suggested tests:** `bun test src/cli/run-granary-chat.test.ts src/tui/parse-chat-submit.test.ts src/tui/interactive-session.test.ts src/tui/rich-tui-view.test.ts`

**Files touched:** `src/cli/run-granary-chat.ts`, `src/cli/granary-runtime.ts`, `src/tui/opentui-interactive.ts`, `src/tui/rich-tui-view.ts`, `src/tui/interactive-session.ts`, `src/tui/parse-chat-submit.ts`.

---

### Milestone 3 — Distribution and release hygiene ✅ **DONE**

**Definition:** Tagged releases produce tested binaries for macOS (arm64/x64) and Linux x64; README documents install without `bun link`.

| Task | Status |
|------|--------|
| T3.1 `release.yml` builds `src/cli/index.ts` + coverage gate | Done |
| T3.2 README install + `bun run build:dmg` documented | Done |
| T3.3 `granary version`, `CHANGELOG.md`, Info.plist from `package.json` | Done |

---

### Milestone 4 — Optional meet capture in default CLI ✅ **DONE**

**Definition:** `granary meet` / calendar-driven capture available in the default runtime.

| Task | Status |
|------|--------|
| T4.1 Port meet/config/import-ics/open-media to default runtime | Done |
| T4.2 macOS: meet-agent + microphone string in `build-granary-app.sh` Info.plist | Done |
| T4.3 `record` gated; points users to `meet start` / `meet stop` | Done |

**Files:** `src/cli/granary-extended-commands.ts`, `src/cli/granary-runtime.ts`, `src/cli/index-runtime.ts`.

---

### TUI polish ✅ **DONE**

- Notes: Markdown headings, lists, blockquotes, rules, `**bold**`, `` `code` `` (`render-notes-markdown.ts`)  
- Ledger dividers and section rhythm (`ledger-decoration.ts`)  
- Transcript/social: badge-aware coloring; chat message separators (▸ / ◇)  
- Social tab: partial-analysis banner when `socialAnalysisPartial`  
- Status badge maps `processed` → ready styling  

---

### Milestone v0.2 — Daemon, menubar, and chat TUI ✅ **DONE**

**Definition:** Background daemon watches calendar, menubar prompts per meeting, `granary chat --tui` provides on-demand chat REPL.

| Task | Status |
|------|--------|
| Daemon module: calendar polling, auto-stop at event end | Done |
| IPC server: agenda, record, skip, stop, shutdown ops | Done |
| Capture control: start/stop ffmpeg + auto-process | Done |
| Granary.app: NSStatusItem menu, Unix socket IPC client, embedded CLI installer | Done |
| `granary chat --tui`: on-demand OpenTUI chat REPL | Done |
| `granary status` (default), `record`, `stop`, `skip` CLI commands | Done |
| Conference-link detection in calendar ICS | Done |
| Per-event snooze: IPC op, menubar item, daemon tick check, `granary snooze` CLI | Done |
| Daemon/IPC integration tests, chat-opentui tests (209 total) | Done |

**Files:** `src/daemon/`, `macos/GranaryMenubar/main.swift`, `src/tui/chat-opentui.ts`, `src/cli/daemon-commands.ts`, `src/cli/daemon-client.ts`, `src/meet-agent/calendar-source.ts`, `src/meet-agent/conference-link.ts`.

---

### Milestone M5 — Runtime unification and structural cleanup ✅ **DONE**

**Definition:** Single CLI runtime; table-driven command routing; testable daemon tick logic; unified TUI session effects.

| Task | Status |
|------|--------|
| Delete duplicate `build-runtime.ts`; migrate all tests to `buildGranaryRuntime` | Done |
| `format-memory-search.ts` for titled memory search output | Done |
| `command-routes.ts` declarative CLI router | Done |
| `withDaemonRequest` helper in daemon CLI commands | Done |
| IPC handler map + `resolveTickAction` pure function | Done |
| `session-effects.ts` unified async session action applier | Done |
| `parseTimestampMs` shared utility | Done |

**Suggested tests:** `bun test src` (209 tests), `bun run test:coverage` (≥80%)

**Files:** `src/cli/granary-runtime.ts`, `src/cli/command-routes.ts`, `src/cli/format-memory-search.ts`, `src/daemon/resolve-tick-action.ts`, `src/tui/session-effects.ts`, `src/utils/parse-timestamp-ms.ts`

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
| `src/daemon/agenda.ts` | Build agenda for menubar |
| `src/daemon/daemon-state.ts` | Persisted daemon state |
| `src/tui/chat-opentui.ts` | Chat-only OpenTUI REPL |
| `src/tui/session-effects.ts` | Unified async TUI session action applier |
| `macos/GranaryMenubar/main.swift` | macOS menubar app |
| `src/pipeline/process-meeting.ts` | Pipeline orchestration |
| `src/tui/rich-opentui-shell.ts` | Legacy OpenTUI shell |
| `src/storage/file-meeting-store.ts` | Persistence |
| `src/memory/hybrid-search.ts` | Cross-meeting retrieval |
| `src/extension-api/load-extension-host.ts` | Extension loading |

---

*End of specification.*
