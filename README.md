# Granary

Local-first meeting intelligence: a **background daemon** watches your calendar, the **Granary** menubar prompts per-meeting Record/Skip, capture uses the **macOS mic indicator**, and **`granary chat --tui`** opens OpenTUI chat on demand.

After you stop a recording, Granary can **process meetings in the background** (one at a time), show **processing status in the menubar**, and send a **macOS notification** when notes are ready or if processing fails.

Think "supercharged Granola": Granary records or imports meetings, transcribes audio with Mistral, analyzes speaker video clips with Interhuman (when video + social analysis are enabled), then asks your configured analysis model (DeepSeek V4 Flash by default through OpenRouter) to produce structured meeting notes with transcript citations, social/contextual observations, decisions, action items, risks, and open questions. **Chat** and **memory search** cite evidence with `[MM:SS]` timestamps when referencing meeting content.

Built with Bun, TypeScript, SQLite, and OpenTUI. Data stays under `GRANARY_HOME` (default `~/.granary`).

See **[CHANGELOG.md](CHANGELOG.md)** (`[Unreleased]`) for the full list of recent additions.

### Milestone feature branches (all merged to `main`)

These parallel work branches were integrated in [PR #8](https://github.com/mallochio/granary/pull/8). Each is fully contained in `main` (no commits ahead of `main`):

| Branch | Capability |
|--------|------------|
| `cursor/smart-clip-cap-43f2` | Rank speaker clips by transcript informativeness when capped at 50 |
| `cursor/structured-export-43f2` | `granary export` with obsidian / notion / json / plain formats |
| `cursor/memory-reindex-rename-43f2` | `granary memory reindex`; auto reindex after `rename-speaker` |
| `cursor/process-notifications-43f2` | macOS notifications on process complete / fail |
| `cursor/menubar-process-status-43f2` | Menubar agenda shows Processing / Failed / Imported |
| `cursor/process-dry-run-43f2` | `granary process --dry-run` stage plan without API calls |
| `cursor/audio-only-profile-43f2` | Skip social for audio-only; `social.enabled` config |
| `cursor/chat-citations-43f2` | Chat prompts require `[MM:SS]` evidence citations |
| `cursor/config-auto-process-43f2` | `daemon.autoProcess` to disable post-capture processing |
| `cursor/process-queue-43f2` | Serialize background `process` jobs after capture |

Run `granary --help` for the canonical command list (kept in sync with the CLI).

## Install

**One-liner** (macOS):

```bash
curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
```

Downloads `Granary.dmg`, installs `Granary.app` to `/Applications`, and on launch refreshes the `granary` CLI in `~/.local/bin` from the app bundle.

The DMG includes a green drag-to-Applications background, and the menubar uses a custom wheat icon.

Options: `bash -s -- --help`, `--with-daemon`, `--install-ffmpeg`. Pin a version: `GRANARY_VERSION=v0.2.2`.

**After install** (calendar):

```bash
granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
```

Open `Granary.app` to start the menubar app. It starts the local daemon automatically and stops it when you quit Granary. If you prefer a standalone background agent, run `granary daemon install` instead.

**From source** (developers):

```bash
bun install
bash scripts/install-local.sh
granary version
```

### Manual install

Download from [GitHub Releases](https://github.com/mallochio/granary/releases):

- **macOS**: Open `Granary-*.dmg`, drag `Granary.app` to Applications. CLI installs on first launch.
- **Linux / other platforms**: use the source install path for now.

While recording, use the **system microphone indicator**. Stop from the menubar or `granary stop`.

**Daemon auto-record modes** (`daemon.autoRecord` in `~/.granary/config.json`):

- `prompt` (default) — Daemon polls calendar but does not auto-record; use the menubar to Record or Skip per event
- `on` — Daemon auto-starts recording when a conference event begins
- `off` — Daemon polls calendar only; no capture or prompts

**Background processing** (`daemon.autoProcess`, default `true`):

- `true` — After capture stops, Granary queues `granary process` automatically (one meeting at a time)
- `false` — Meeting stays at `imported` until you run `granary process` manually

The menubar agenda shows linked meetings as **(Processing…)**, **(Failed)**, or **(Imported)** while you wait for notes.

## Quick Start

### Demo Mode

```bash
granary doctor
granary import ./meeting.mp4 "Sync"
granary process <meeting-id> --demo
granary chat --tui
```

If chat answers with `demo summary`, Granary is using the built-in demo LLM. Configure a real provider in `~/.granary/.env`:

```bash
GRANARY_LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
```

Provider env is loaded from `~/.granary/.env`; shell environment variables override that file. Full reference: **[docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)**.

### Real Providers

For the full "supercharged Granola" path, use native Mistral for transcription, Interhuman for video/social analysis, and OpenRouter for notes/chat:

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
MEETING_ID=$(granary import ./meeting.mp4 "Customer call")
granary process "$MEETING_ID" --dry-run   # optional: preview stages and clip count, no API calls
granary process "$MEETING_ID"
granary logs "$MEETING_ID"
```

The output lives under `~/.granary/meetings/<meeting-id>/analysis/`: `transcript.normalized.json`, `interhuman.raw.jsonl`, `social.normalized.json`, `timeline.json`, `notes.md`, `notes.structured.json`, and `processing-log.jsonl`.

Mistral diarization gives Granary stable speaker ids like `speaker_a` and `speaker_b`. Granary does not guess real names from faces or voices. If you know who spoke, rename speakers after processing and regenerate notes:

```bash
granary rename-speaker "$MEETING_ID" speaker_a "Avery"
granary rename-speaker "$MEETING_ID" speaker_b "Blake"
granary process "$MEETING_ID" --from notes
```

Renaming a speaker on an already-processed meeting also **re-indexes memory** so `granary memory search` and chat find the new labels. To re-index without renaming:

```bash
granary memory reindex "$MEETING_ID"
```

The regenerated `notes.md` will use those names while preserving the stable speaker ids in raw artifacts.

### Export notes

```bash
granary export "$MEETING_ID" ./notes.md
granary export "$MEETING_ID" ./vault.md --format obsidian
granary export "$MEETING_ID" ./notion.md --format notion
granary export "$MEETING_ID" ./structured.json --format json
```

Formats use `analysis/notes.structured.json` when present, or fall back to `notes.md`.

## Quick mental model

Think of Granary as five connected parts.

`Capture control` decides when a meeting is recorded (daemon, menubar, `granary record`).
`Meeting storage` keeps raw media and all derived artifacts under `~/.granary/meetings/<id>/`.
`Pipeline` transforms media into a Mistral transcript, Interhuman social/video signals, timeline, and notes.
`Memory index` turns processed meetings into searchable chunks in `memory.db`.
`Chat` uses those local artifacts and memory results to answer questions.

Most confusion disappears if you inspect one meeting folder while running `granary logs <meeting-id>`, because each pipeline stage writes both artifacts and stage events in order.

## High-level architecture

Granary is two systems that share the same local storage.

The first system is capture and orchestration: daemon, menubar, and CLI commands coordinate when to record and when to process. The second system is analysis and retrieval: the pipeline generates transcript/social/timeline/notes artifacts, then memory indexing powers chat and search.

```mermaid
flowchart LR
  user[User]
  cli[CLI and Menubar]
  daemon[Daemon]
  pipeline[Pipeline]
  localStore[Local Storage under ~/.granary]
  providers[Optional Providers]
  chat[Chat and Memory Search]

  user --> cli
  cli --> daemon
  cli --> pipeline
  daemon --> pipeline
  pipeline --> localStore
  pipeline --> providers
  localStore --> chat
  user --> chat
```

### What runs where

`granary daemon` and `Granary.app` manage calendar-aware recording and control flow. `granary process` runs the meeting pipeline stages. `granary chat` and `granary memory search` read local artifacts and memory index, then optionally call LLM providers for responses.

### What stays local vs what is sent out

Meeting media, derived artifacts, and memory DB live in `~/.granary`. External API calls happen only when configured: Mistral for transcription, Interhuman for social clip analysis, and OpenRouter for notes/chat completions.

## Test with your own recordings (real providers)

If you want a true end-to-end run on your own media, use a short recording where people are actually speaking and avoid `--demo`.

Put provider config in `~/.granary/.env` so Granary can read it in every runtime path:

```bash
GRANARY_LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=your_openrouter_api_key

GRANARY_TRANSCRIPTION_PROVIDER=mistral
MISTRAL_API_KEY=your_mistral_api_key

GRANARY_SOCIAL_PROVIDER=interhuman
INTERHUMAN_API_KEY=your_interhuman_api_key
```

Then run:

```bash
granary doctor
MEETING_ID=$(granary import "/path/to/your-recording.mp4" "My recording")
granary process "$MEETING_ID"
granary logs "$MEETING_ID"
```

For a successful Interhuman run, `granary logs` should show `transcribing` completed with timestamped segments, `segmenting_video` with `clipCount > 0`, `analyzing_social` with `completed` entries, and final `processing` with `socialPartial: false`.

Artifacts are written to `~/.granary/meetings/<meeting-id>/analysis/`. The most important files are `transcript.normalized.json`, `interhuman.raw.jsonl`, `social.normalized.json`, and `processing-log.jsonl`.

For long recordings, prefer native Mistral transcription with `MISTRAL_API_KEY`. OpenRouter Speech-to-Text can work for short audio, but the selected Voxtral model may reject larger audio inputs. A local 16-minute Zoom recording was verified with native Mistral transcription, Interhuman social analysis, OpenRouter notes, and memory indexing; active-speaker crop planning ran but fell back to full-frame clips because the sampled frames were visually ambiguous. Notes are generated by the configured LLM (DeepSeek V4 Flash by default through OpenRouter) from the Mistral transcript, Interhuman signals, and relevant memory context.

Preview what processing will do (no writes, no provider calls):

```bash
granary process <meeting-id> --dry-run
```

If you need to rerun only the social stage after changing provider keys or settings, use:

```bash
granary process <meeting-id> --from social
```

Disable automatic processing after capture:

```bash
granary config set daemon.autoProcess false
```

### Reproduce The Local Zoom Test

If you have a Zoom recording at `data/video1.mp4`, you can reproduce the verified end-to-end test:

```bash
cat > ~/.granary/config.json <<'EOF'
{
  "interhuman": {
    "cropActiveSpeaker": true,
    "tileConfidenceThreshold": 0.65,
    "tileSampleFps": 1,
    "cropPaddingPx": 8
  },
  "transcription": { "provider": "mistral" },
  "llm": { "provider": "openrouter", "model": "deepseek/deepseek-v4-flash" }
}
EOF

granary doctor
MEETING_ID=$(granary import data/video1.mp4 "Zoom video test")
granary process "$MEETING_ID"
granary logs "$MEETING_ID"
open ~/.granary/meetings/"$MEETING_ID"/analysis/notes.md
```

On the verified sample run, native Mistral produced 411 transcript segments across 2 diarized speakers, Interhuman processed 50 speaker video clips, Granary normalized 53 social signals, generated 464 timeline events, and wrote supercharged notes. The active-speaker crop detector ran, sampled frames, and correctly fell back to full-frame clips because that recording did not expose a confident gallery-tile layout.

## How processing works under the hood

Granary does staged processing in `src/pipeline/process-meeting.ts`. It extracts audio from video, sends audio to Mistral transcription, plans speaker video clips from transcript timing, sends clips to Interhuman for social signals, synthesizes a timeline, generates notes with the configured analysis LLM, and indexes memory for search and chat.

The social stage depends on transcript timing. If transcript segments have no usable timestamps, clip planning can produce zero clips, which means Interhuman has nothing to analyze. Granary writes stage-by-stage JSONL logs so you can see exactly where this happens.

Provider loading goes through `src/extension-api/load-extension-host.ts` and `src/extensions/built-ins.ts`. Interhuman runs only when `GRANARY_SOCIAL_PROVIDER=interhuman`, `INTERHUMAN_API_KEY` is available, the meeting has **video** media, and `social.enabled` is not `false` in config. **Audio-only** captures skip social stages with an explicit skip reason in `processing-log.jsonl`.

### Pipeline stage diagram

```mermaid
flowchart TD
  importedMedia[Imported Media]
  extractAudio[Extract Audio]
  transcribe[Transcribe Audio with Mistral]
  planClips[Plan Speaker Video Clips]
  socialAnalysis[Analyze Clips with Interhuman]
  synthTimeline[Synthesize Timeline]
  generateNotes[Generate Notes]
  indexMemory[Index Memory]
  ready[Processed Meeting]

  importedMedia --> extractAudio
  extractAudio --> transcribe
  transcribe --> planClips
  planClips --> socialAnalysis
  socialAnalysis --> synthTimeline
  synthTimeline --> generateNotes
  generateNotes --> indexMemory
  indexMemory --> ready
```

### Artifacts produced by stage

`transcribing` writes `analysis/transcript.normalized.json`. `analyzing_social` writes `analysis/interhuman.raw.jsonl` and `analysis/social.normalized.json` (skipped for audio-only or when `social.enabled` is false). `synthesizing_timeline` writes `analysis/timeline.json`. `generating_notes` writes `analysis/notes.md` and `analysis/notes.structured.json`. Each stage appends status entries to `analysis/processing-log.jsonl`.

### What Makes The Summary "Supercharged"

The notes prompt asks the configured analysis model to treat the Mistral diarized transcript as the factual source of truth, Interhuman video/social signals as supporting nonverbal context, and memory search as relevant past context. The generated notes are structured like Granola-style meeting notes, but add social/engagement observations, risks, and cross-meeting context when evidence exists.

### Resume and dry-run

| Flag / command | Use when |
|----------------|----------|
| `granary process <id> --dry-run` | You want stage plan + estimated clip count before spending API credits |
| `granary process <id> --from social` | Transcript is fine; re-run Interhuman after key or config changes |
| `granary process <id> --from notes` | Transcript/social are fine; regenerate notes (e.g. after `rename-speaker`) |
| `granary process <id> --from transcript` | Re-transcribe from extracted audio onward |

### How multi-person video processing works

Granary processes social signals from speaker-aware clips, not from the whole video in one request.

It first uses the transcript speaker turns. Adjacent turns from the same speaker are merged when the silence gap is small (default 750ms). Then each merged window gets padding (default 500ms) but is clamped if another speaker overlaps. Long windows are split (default max 120s) and tiny windows are dropped (default min 3s). When a meeting would produce more than **50 clips**, Granary keeps the most **informative** windows (by transcript word count and segment density, not just duration). Each clip is extracted with ffmpeg, uploaded for social analysis, then mapped back onto meeting time so timeline and chat can use a single global clock.

```mermaid
flowchart TD
  transcriptTurns[Transcript Speaker Turns]
  mergeTurns[Merge Nearby Same-Speaker Turns]
  padClamp[Pad Window and Clamp Overlaps]
  splitClips[Split Long Windows and Drop Tiny Clips]
  extractClips[Extract MP4 Clips]
  analyzeParallel[Analyze Clips in Parallel]
  remapSignals[Remap Clip Signals to Meeting Timeline]
  socialOutput[Write social.normalized.json]

  transcriptTurns --> mergeTurns
  mergeTurns --> padClamp
  padClamp --> splitClips
  splitClips --> extractClips
  extractClips --> analyzeParallel
  analyzeParallel --> remapSignals
  remapSignals --> socialOutput
```

When multiple people talk over each other, overlap clamping can shorten or skip some windows to avoid mixing speakers in a single clip. That improves signal quality, but can reduce clip count for very noisy cross-talk segments.

## Configuration (`~/.granary/config.json`)

Common keys (see `granary config get <key>` / `granary config set <key> <value>`):

```json
{
  "daemon": {
    "calendarIcsUrl": "https://calendar.google.com/calendar/ical/...",
    "autoRecord": "prompt",
    "autoProcess": true
  },
  "social": {
    "enabled": true
  },
  "transcription": { "provider": "mistral" },
  "llm": {
    "provider": "openrouter",
    "model": "deepseek/deepseek-v4-flash"
  },
  "interhuman": {
    "cropActiveSpeaker": false,
    "maxParallelUploads": 2
  }
}
```

- **`daemon.autoProcess`** — run pipeline after menubar/daemon capture stops (default `true`)
- **`social.enabled`** — set `false` to skip Interhuman even for video (saves cost; notes use transcript only)
- **`interhuman.*`** — clip bounds, parallelism, optional active-speaker cropping (below)

Provider API keys stay in `~/.granary/.env` (`MISTRAL_API_KEY`, `OPENROUTER_API_KEY`, `INTERHUMAN_API_KEY`, etc.).

## Troubleshooting

If `granary doctor` shows `info social analysis disabled in config`, Interhuman is skipped by `social.enabled=false`.

If `granary doctor` shows `warn INTERHUMAN_API_KEY`, put the key in `~/.granary/.env` or in macOS keychain so runtime can read it outside interactive shells.

If processing failed in the background, check the menubar **(Failed)** suffix or run `granary logs <meeting-id>`. On macOS you should also get a Notification Center alert when processing completes or fails.

If `granary logs <meeting-id>` shows `segmenting_video` with `clipCount: 0`, transcription likely has missing or zero-length segment timing, so there are no valid clips for Interhuman upload.

If `analyzing_social` has `failed` events and `socialPartial: true`, open `analysis/processing-log.jsonl` for per-clip errors and rerun with `granary process <meeting-id> --from social` after fixing provider setup.

If processing finishes but social signals are empty, check these files together: `analysis/transcript.normalized.json`, `analysis/interhuman.raw.jsonl`, `analysis/social.normalized.json`, `analysis/processing-log.jsonl`.

### Debugging flow

```mermaid
flowchart TD
  start[Run granary logs meetingId]
  doctor[Run granary doctor]
  keyWarn{warn INTERHUMAN_API_KEY?}
  clipCount{clipCount is 0?}
  socialFailed{analyzing_social failed?}
  fixKey[Fix key in ~/.granary/.env or keychain]
  fixTranscript[Inspect transcript timing in transcript.normalized.json]
  inspectErrors[Read per-clip errors in processing-log.jsonl]
  rerunSocial[Rerun process from social stage]
  success[Social signals and raw Interhuman responses present]

  start --> doctor
  doctor --> keyWarn
  keyWarn -->|yes| fixKey
  keyWarn -->|no| clipCount
  fixKey --> rerunSocial
  clipCount -->|yes| fixTranscript
  clipCount -->|no| socialFailed
  fixTranscript --> rerunSocial
  socialFailed -->|yes| inspectErrors
  socialFailed -->|no| success
  inspectErrors --> rerunSocial
  rerunSocial --> success
```

Chat defaults to OpenRouter model `deepseek/deepseek-v4-flash` when OpenRouter is configured. Users can change model and system prompt without editing shell files:

```bash
granary config set llm.model openai/gpt-4o-mini
granary config set llm.systemPrompt "You are Granary, a concise meeting chief of staff."
```

The same `llm.model` controls generated meeting notes, and `llm.systemPrompt` is passed to the notes model as analysis guidance. The chat TUI sends recent turns as conversation history, so follow-up questions can refer to the previous exchange. Replies are prompted to include **`[MM:SS]` citations** when they reference transcript or memory evidence.

## Commands

### Status & capture

- `granary` / `granary status` — Daemon + recording status, upcoming meetings
- `granary daemon run|install|uninstall|stop` — Background calendar + capture agent; the menubar app starts `daemon run` automatically
- `granary record` / `granary stop` / `granary skip <event-id>` — IPC to daemon
- `granary snooze <event-id> [minutes]` — Snooze calendar event (default 10m)
- `granary meet start|stop` / `import-ics` — Manual capture helpers

### Meetings & pipeline

- `granary import <media> [title]` — Add a meeting from file
- `granary process <id> [--demo] [--dry-run] [--from <stage>]` — Run pipeline (`--from`: `scratch` default, `transcript`, `social`, `notes`)
- `granary list` / `granary delete <id>` — Library management
- `granary logs <id>` — Processing log + progress summary
- `granary rename-speaker <id> <speaker_id> <label>` — Fix speaker names; re-indexes memory when processed

### Chat & memory

- `granary chat --tui` — OpenTUI chat (per-meeting or `/all` with `a` or `/all` prefix)
- `granary chat [message]` / `granary chat --all` — One-shot Q&A
- `granary memory search <query>` — Hybrid FTS + embedding search across meetings
- `granary memory reindex <id>` — Rebuild memory index from processed artifacts

### Export & ops

- `granary export <id> <output> [--format obsidian|notion|json|plain]` — Share notes (default `plain`)
- `granary doctor` — ffmpeg, keys, provider registry
- `granary config get|set <key> [value]` — `config.json` helpers
- `granary version` / `granary --help`

### Legacy / optional

- `granary browse` / `granary open [id]` — Full meeting TUI (legacy; prefer `chat --tui`)
- `granary open-media <id> [offset]` — Play media with ffplay

## Develop

```bash
bun install
bun test src              # 280+ tests
bun run test:coverage     # ≥80% line coverage gate
bun run lint
bun run build:dmg         # macOS Granary.app + DMG
```

Canonical architecture and env reference: **[docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)**.

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Active-speaker cropping

Granary can optionally crop speaker video clips to the active participant tile before sending them to Interhuman. This is useful for Zoom or Meet gallery recordings where the full frame contains multiple people.

The feature is disabled by default. When it is off, or when tile confidence is low, Granary keeps the existing full-frame Interhuman clip path.

Enable it in `~/.granary/config.json`:

```json
{
  "interhuman": {
    "cropActiveSpeaker": true,
    "tileConfidenceThreshold": 0.65,
    "tileSampleFps": 1,
    "cropPaddingPx": 8
  }
}
```

When enabled, Granary writes:

- `analysis/tile-tracks.json`
- `analysis/speaker-tile-assignments.json`
- `analysis/crop-plans.json`

Crop plans with enough confidence produce cropped Interhuman uploads through ffmpeg's `crop=w:h:x:y` filter. Low-confidence plans fall back to the current full-frame clip path.

What it does:

1. Sampled-frame tile detection from ffmpeg PPM frames for side-by-side, 2x2, and 3x3 gallery layouts.
2. Static gallery grid fallback from video dimensions and diarized speaker count when frame sampling is unavailable.
3. IoU-based tile tracking, layout-change splitting, and coordinate smoothing for stable crop commands.
4. Speaker-to-tile assignment using active-speaker border cues first, then per-tile motion energy, then confidence fallback.
5. Confidence-gated crop plans.
6. Crop-aware ffmpeg extraction.
7. Processing log stages: `detecting_tiles`, `tracking_tiles`, `assigning_speaker_tiles`.

Current limitations:

1. Visual assignment is heuristic, not a face-recognition or identity model.
2. It is tuned for common gallery layouts with visible gutters or active-speaker borders.
3. Ambiguous layouts, weak motion cues, or low confidence fall back to full-frame clips.

This keeps current behavior reliable while producing single-person feeds only when tile tracking confidence is high.
