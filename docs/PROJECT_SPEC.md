# Granary — Project specification

**Version:** 0.1.0 (spec revision 2026-05-23)  
**Canonical doc:** This file is the only document under `docs/`. It is written for a context-wiped LLM or a new human contributor.

---

## 1. Goal and non-goals

### Goal

**Granary** is a **local-first, terminal-native meeting assistant**: import recordings, process them with pluggable AI providers (transcription, optional social video analysis, LLM notes), browse results in an **OpenTUI** interface, search across meetings offline, and ask questions per meeting or across the corpus.

Product metaphor: “supercharged Granola” — timeline-first notes, speaker-aware transcript, honest social-signal attribution, cross-meeting memory — without cloud lock-in for stored files.

### Non-goals (current)

- Hosted SaaS or multi-user sync
- Full desktop app as the primary UX (macOS `.app` / DMG exist as optional distribution; CLI + TUI are canonical)
- Real-time live meeting capture in the **default** CLI (meet-agent code exists under `src/meet-agent/` but is wired only in `build-runtime.ts` for tests/advanced use)
- Replacing or deleting `legacy/` Swift/OpenOats code
- Perfect parity with commercial meeting bots (calendar auto-join, cloud recording, etc.)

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
| OpenTUI library + meeting screens + in-meeting chat | Done | `src/tui/rich-opentui-shell.ts`, `src/tui/opentui-interactive.ts` |
| CLI: import, process, list, delete, doctor, memory search, rename-speaker | Done | `src/cli/granary-runtime.ts` |
| CLI: **chat**, **chat --all**, **logs**, **export** | Done (M1) | Same runtime; routed in `src/cli/index-runtime.ts` |
| Extension API v2 + built-ins + `examples/` | Done | `src/extension-api/` |
| Tests + ≥80% line coverage gate | Done | `bun test src`, `bun run test:coverage` |

### Planned / not in default CLI

| Feature | Milestone | Notes |
|---------|-----------|--------|
| TUI cross-meeting ask (`--all` in Chat tab) | M2 | CLI `granary chat --all` works; TUI does not yet |
| Markdown rendering in Notes tab, richer transcript UX | M2+ | See TUI polish items below |
| Release binaries / DMG CI polish | M3 | `scripts/build-granary-binary.sh`, `.github/workflows/release.yml` |
| `granary meet`, `record`, `config`, `import-ics`, `open-media` in default runtime | M4 | Implemented in `src/cli/build-runtime.ts` (tests / full runtime only) |
| Live macOS recording UX | M4+ | `src/recording/`, meet-agent stubs |

---

## 3. Repository layout

```
/
  src/                    # All application TypeScript (CLI, TUI, pipeline, storage, …)
    cli/                  # Entry: index.ts → buildGranaryRuntime
    tui/                  # OpenTUI shells and view models
    pipeline/             # process-meeting and stages
    storage/              # FileMeetingStore, artifacts
    memory/               # SQLite FTS + hybrid search
    extension-api/      # Extension host, registry, v2 events
    extensions/           # Built-in providers (demo, mistral, openrouter, interhuman)
    meet-agent/           # Capture/calendar (not default CLI)
    domain/               # Shared types (timeline, transcript, notes)
    providers/            # HTTP clients for external APIs
    config/               # granary-config.json helpers
  examples/               # Sample extensions (noop-stt, notion)
  scripts/                # Coverage gate, DMG/binary build
  docs/                   # PROJECT_SPEC.md only
  legacy/                 # Historical Swift app (read-only reference)
  .github/workflows/      # ci.yml, test.yml, release.yml
```

**Entry point:** `src/cli/index.ts` (`package.json` → `bin.granary`).

**Default runtime:** `buildGranaryRuntime` in `src/cli/granary-runtime.ts`.

**Full runtime (tests):** `buildDefaultRuntime` in `src/cli/build-runtime.ts` — adds meet, config, record, import-ics, open-media, stdin interactive open, etc.

---

## 4. Architecture

```mermaid
flowchart TB
  subgraph cli [CLI layer]
    index[index.ts]
    granaryRt[granary-runtime.ts]
    router[index-runtime.ts]
    index --> granaryRt --> router
  end

  subgraph ui [TUI layer]
    opentui[opentui-interactive.ts]
    richShell[rich-opentui-shell.ts]
    granaryRt --> opentui --> richShell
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
  pipeline --> store
  pipeline --> extHost
  pipeline --> memory
```

### Module responsibilities

| Module | Responsibility |
|--------|----------------|
| `src/cli/` | Argument routing, doctor, export, shell commands for ffmpeg |
| `src/tui/` | OpenTUI rendering, keyboard model, chat input in meeting view |
| `src/pipeline/` | Staged processing, progress log, timeline synthesis, notes |
| `src/storage/` | `GRANARY_HOME/meetings/<id>/` layout, import, artifact I/O |
| `src/memory/` | Index chunks into `memory.db`, hybrid retrieval |
| `src/extension-api/` | Load built-ins + `~/.granary/extensions`, provider registry |
| `src/meet-agent/` | Calendar + capture session (optional / full runtime) |

---

## 5. Key user flows

### Flow A — First meeting (demo, no API keys)

```bash
bun install && bun link
export GRANARY_HOME=/tmp/granary-demo
granary import ./sample.mp4 "Demo"
granary process <id> --demo
granary open <id>          # TTY → OpenTUI; else plain text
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

---

## 6. Public interfaces

### 6.1 CLI commands (default runtime)

| Command | Purpose |
|---------|---------|
| `granary` | Open TUI (meeting library) |
| `granary open [id] [screen]` | TUI; optional meeting + screen (`overview`, `transcript`, `social`, `notes`, `chat`, `help`) |
| `granary open <id> --print` | Plain-text snapshot (no TUI) |
| `granary import <path> [title]` | Import media; prints meeting id |
| `granary process <id> [--demo] [--from <stage>]` | Run pipeline |
| `granary list` | List meetings (id, status, title) |
| `granary delete <id>` | Remove meeting directory + related data |
| `granary doctor` | Check env, ffmpeg, providers |
| `granary memory search <query>` | Hybrid FTS + embedding search |
| `granary chat <id> <query>` | Per-meeting LLM Q&A |
| `granary chat --all <query>` | Cross-meeting LLM Q&A via memory retrieval |
| `granary logs <id>` | Print processing log + progress line |
| `granary export <id> <output.md>` | Export markdown bundle |
| `granary rename-speaker <id> <speaker-id> <label>` | Relabel speaker in artifacts |

**Not routed by default** (see `build-runtime.ts`): `meet`, `record`, `config`, `import-ics`, `open-media`, etc.

### 6.2 TUI (OpenTUI, requires TTY)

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

**Chat tab:** type in input bar, **Enter** — uses meeting transcript + notes (LLM required). Does not yet expose `chat --all` scope.

### 6.3 Extension API (summary)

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
  meetings/<meeting-id>/
    meeting.json
    media/original.*, audio.wav
    analysis/
      transcript.normalized.json
      social.normalized.json
      timeline.json
      notes.md
      processing-log.jsonl
      interhuman.raw.jsonl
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
| `GRANARY_SOCIAL_PROVIDER` | e.g. `interhuman` (optional) |
| `INTERHUMAN_API_KEY` | Social clip analysis |

Optional `~/.granary/config.json` — transcription/LLM model IDs, Interhuman concurrency and clip bounds (`src/config/granary-config.ts`).

Template: repo root `.env.example`.

---

## 9. Build, run, and test

```bash
bun install
bun link                    # exposes `granary` CLI

bun test src                # unit + integration tests
bun run test:coverage       # ≥80% line coverage (scripts/check-coverage.ts)
bun run typecheck
bun run lint
bun run doctor              # shortcut: bun src/cli/index.ts doctor
bun run build:standalone    # compile dist/granary
```

**Stack:** Bun 1.x, TypeScript 5.x, `@opentui/core`, Biome linter, ffmpeg/ffprobe on PATH for real media.

**CI:** `.github/workflows/ci.yml`, `test.yml`, `release.yml` — all use `src/` paths.

---

## 10. Error handling, logging, and operations

- **User-visible errors:** stderr/stdout messages from CLI handlers; `meeting.json` `lastError` on pipeline failure
- **Processing log:** append-only `analysis/processing-log.jsonl`; `granary logs` prints raw log + `formatProcessingProgress(computeProcessingProgress(...))`
- **Partial social:** `socialAnalysisPartial` on index; failed clips skipped in raw JSONL
- **Demo mode:** `--demo` uses built-in demo providers — no external API calls for STT/LLM
- **Doctor:** checks ffmpeg, API keys, registry provider IDs (`src/cli/doctor.ts`)
- **Privacy:** Local files + SQLite by default; audio/clips/text chunks sent only to configured providers (see §11)

---

## 11. Privacy and external APIs

Data stays under `GRANARY_HOME` unless you call providers:

1. **Mistral** — `audio.wav` uploaded for diarized transcript  
2. **Interhuman** — speaker MP4 clips (optional)  
3. **OpenRouter** — timeline text, memory snippets, chat prompts for notes/replies  

No automatic cloud backup of `memory.db` or meeting folders.

---

## 12. Open questions and assumptions

- **“Feature complete”** for v0.1 means: recorded-meeting MVP with default CLI parity for chat/logs/export and stable TUI — not full meet-agent or desktop distribution polish.
- **Flaky test:** `process-meeting-raw-social-append` may flake under parallel `bun test`; marked `test.serial` where needed.
- **Memory delete:** assume `deleteMeeting` should remove FTS rows; confirm when extending delete.
- **Linux OpenTUI:** optional platform-specific `@opentui/core-linux-x64` for CI smoke renders.

---

## 13. Feature-completion plan (roadmap)

### Milestone 1 — Default CLI coherence ✅ **DONE**

**Definition:** `granary chat`, `granary chat --all`, `granary logs`, `granary export` work in the shipped runtime without switching to `build-runtime.ts`.

| Task | Status |
|------|--------|
| Implement handlers in `granary-runtime.ts` | Done |
| Wire routes in `index-runtime.ts` | Done |
| Tests in `granary-runtime-cli.test.ts` | Done |

**Suggested tests:** `bun test src/cli/granary-runtime-cli.test.ts`

**Files touched:** `src/cli/granary-runtime.ts`, `src/cli/index.ts`, `src/cli/index-runtime.ts`, tests updating `buildGranaryRuntime`.

---

### Milestone 2 — TUI cross-meeting intelligence

**Definition:** From TUI Chat tab (or dedicated screen), user can ask across all indexed meetings with same quality as `granary chat --all`.

| Task | Engineering |
|------|-------------|
| T2.1 | Add “all meetings” mode to chat input in `opentui-interactive.ts` / `rich-tui-view.ts` |
| T2.2 | Reuse `hybridMemorySearch` + `buildMemoryChatPrompt` |
| T2.3 | UX: show retrieval snippets or “sources” line in chat history |

**Dependencies:** M1 (CLI path proven).  
**Risks:** OpenTUI layout space; latency on large corpora.  
**Tests:** TUI model tests + integration with demo LLM; optional smoke with memory fixtures (`src/memory/memory-corpus.integration.test.ts`).

**Expected files:** `src/tui/opentui-interactive.ts`, `src/tui/rich-tui-view.ts`, `src/tui/meeting-app-model.ts`, tests under `src/tui/`.

---

### Milestone 3 — Distribution and release hygiene

**Definition:** Tagged releases produce tested binaries for macOS (arm64/x64) and Linux x64; README documents install without `bun link`.

| Task | Engineering |
|------|-------------|
| T3.1 | Verify `release.yml` artifacts after `src/` move |
| T3.2 | Document DMG flow (`bun run build:dmg`) |
| T3.3 | Version stamping / changelog convention |

**Tests:** CI release workflow dry-run; smoke `dist/granary doctor`.

**Expected files:** `.github/workflows/release.yml`, `scripts/build-granary-binary.sh`, `README.md`.

---

### Milestone 4 — Optional meet capture in default CLI

**Definition:** `granary meet` / calendar-driven capture available without test-only `buildDefaultRuntime`.

| Task | Engineering |
|------|-------------|
| T4.1 | Port meet commands from `build-runtime.ts` behind feature flag or subcommand group |
| T4.2 | macOS permissions documentation |
| T4.3 | Finish or gate `record` stub |

**Dependencies:** Platform-specific testing (macOS).  
**Risks:** ffmpeg screen capture variability.  
**Tests:** `src/cli/meet-commands.test.ts`, meet-agent unit tests.

**Expected files:** `src/cli/granary-runtime.ts` or split `granary-full-runtime.ts`, `src/meet-agent/*`.

---

### TUI polish (ongoing, post-M2)

- Render `notes.md` with basic Markdown structure in Notes tab  
- Transcript `linkedSignalIds` badges with probability + caveats  
- Surface `socialAnalysisPartial` in Social screen  

---

## 14. Quick reference — important paths

| Path | Role |
|------|------|
| `src/cli/index.ts` | CLI entry |
| `src/cli/granary-runtime.ts` | Default command implementations |
| `src/cli/build-runtime.ts` | Full runtime (tests) |
| `src/pipeline/process-meeting.ts` | Pipeline orchestration |
| `src/tui/rich-opentui-shell.ts` | OpenTUI shell |
| `src/storage/file-meeting-store.ts` | Persistence |
| `src/memory/hybrid-search.ts` | Cross-meeting retrieval |
| `src/extension-api/load-extension-host.ts` | Extension loading |

---

*End of specification.*
