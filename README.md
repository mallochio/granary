# Granary

Local-first meeting intelligence: a **background daemon** watches your calendar and records meeting **audio**, a staged pipeline turns it into a **diarized transcript** and **structured notes**, and a local **memory index** lets you search across every meeting.

After you stop recording, Granary **queues processing in the background** (one meeting at a time) and sends a **macOS notification** when notes are ready.

**Release:** [v0.3.0](https://github.com/mallochio/granary/releases/tag/v0.3.0) · [Changelog](CHANGELOG.md) · Spec: [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)

> **Removed after v0.3.0.** The full-screen TUI (`granary open`, `granary browse`, `granary chat --tui`), the `granary chat` command, the Interhuman video social-signal analysis, the Swift menubar app and its DMG, and video capture are gone from this branch. The [v0.3.0 tag](https://github.com/mallochio/granary/tree/v0.3.0) and [release](https://github.com/mallochio/granary/releases/tag/v0.3.0) are the way back to the TUI, chat, social-signal analysis, the menubar and video capture. The visual-frame and presentation (slide) analysis was never part of a release; it last exists at commit [`06284309`](https://github.com/mallochio/granary/tree/06284309) on `main`.
>
> **Recording from a menubar is gone** until the new app in `dictation/` is wired to the daemon. Until then, record and check status from the CLI: `granary record [title]`, `granary stop`, `granary status`, `granary skip <event-id>`, `granary snooze <event-id> [mins]`, and `granary daemon run|install|uninstall|stop`.

## Dictation app (`dictation/`)

`dictation/` holds Granary's menu-bar app, built on AssemblyAI's [Blurt](https://github.com/AssemblyAI/blurt) (MIT) and imported with `git subtree` (`git subtree pull --prefix=dictation blurt main` brings in upstream changes). Hold the dictation key, speak, and the cleaned-up text is pasted. Dictation runs on any OpenAI-compatible transcription endpoint, Mistral `voxtral-mini-transcribe-3` by default, and the cleanup prompt is editable in Settings › Styles › Dictation service. AssemblyAI stays selectable. The `Dictation app` workflow builds an ad-hoc signed `Granary.app` on every push; download it from the run's artifacts.

## Running the app (untested on a real Mac)

Nothing in `dictation/` has run on a real Mac yet: CI compiles it, runs its unit tests against fake services, and builds the app, but no person has dictated with it. The app is ad-hoc signed and not notarized.

1. Open the latest green **Dictation app** run under Actions, download the `Granary-<commit>` artifact and unzip it. Or build it yourself on macOS 26 with Xcode 26: `cd dictation && scripts/ci-xcodegen.sh && (cd App/Blurt && xcodegen generate) && open App/Blurt/Blurt.xcodeproj`, then run the Blurt scheme.
2. Run `xattr -dr com.apple.quarantine Granary.app`, move it to /Applications and open it.
3. Grant **Microphone** and **Accessibility** when asked (Accessibility pastes the text). Because the signature is ad-hoc, every new build needs Accessibility granted again: remove the old Granary entry in System Settings › Privacy & Security › Accessibility first.
4. In setup, paste a Mistral API key under Transcription service. Settings › Styles › Dictation service holds the endpoint, the models and the cleanup prompt.

Known to be untested: dictation against the live Mistral API, `context_bias` taking effect, the cleanup prompt editor, switching to AssemblyAI, and everything that touches the Keychain.

## Why Granary (supercharged Granola)

[Granola](https://www.granola.ai/)-style notes are the baseline: calendar-aware capture, diarized transcript, and structured meeting summaries. Granary adds a local-first pipeline that stays on your machine:

| | Granola-shaped core | Granary extras |
|---|---------------------|----------------|
| Capture | Calendar-aware recording | Daemon modes, `granary record`, skip, snooze |
| Transcript | What was said | Mistral Voxtral diarization (`speaker_a`, `speaker_b`, …) |
| Notes | Summary, decisions, actions | Same sections, plus risks, open questions and relevant past context |
| Memory | — | **Cross-meeting search** with `[MM:SS]` timestamps |
| Privacy | — | Artifacts under `~/.granary`; APIs only when you configure keys |
| Cost control | — | `process --dry-run`, resume stages |

Notes treat the **transcript as truth** and **past meetings** as optional cross-links, not the other way around.

## How it fits together

Four pieces share one folder per meeting under `~/.granary/meetings/<id>/`:

1. **Capture**: the daemon or the CLI decides when to record (audio only).
2. **Storage**: raw media + `analysis/*` artifacts.
3. **Pipeline**: audio → transcript → timeline → notes → memory index.
4. **Memory**: SQLite hybrid search across meetings.

```mermaid
flowchart LR
  user[You]
  cli[CLI]
  daemon[Daemon]
  pipeline[Pipeline]
  store["~/.granary"]
  apis[Mistral / OpenRouter]
  search[Memory search]

  user --> cli
  cli --> daemon
  cli --> pipeline
  daemon --> pipeline
  pipeline --> store
  pipeline --> apis
  store --> search
  user --> search
```

**Local by default:** media, transcripts, notes, and `memory.db` stay on disk. Cloud calls only for configured providers (transcription, LLM notes).

## What happens under the hood

Staged processing (`granary process`): each stage writes files and log lines you can inspect with `granary logs <id>`:

```mermaid
flowchart TD
  media[Imported or recorded media]
  audio[Extract audio]
  stt[Mistral diarized transcript]
  timeline[Synthesize timeline]
  notes[LLM structured notes]
  memory[Index for search]
  done[Processed]

  media --> audio
  audio --> stt
  stt --> timeline
  timeline --> notes
  notes --> memory
  memory --> done
```

**Video files:** `granary import <file.mp4>` still works; the extract-audio stage pulls the audio track with ffmpeg and the rest of the pipeline only uses audio. Audio imports skip that stage (logged as skipped in `processing-log.jsonl`).

**Outputs** (`analysis/`): `transcript.normalized.json`, `timeline.json`, `notes.md`, `notes.structured.json`, `processing-log.jsonl`. Older meetings may also contain social-signal or frame artifacts; this version ignores them.

## Install

From source (macOS or Linux; needs [Bun](https://bun.sh) and ffmpeg):

```bash
git clone https://github.com/mallochio/granary.git && cd granary
bun install && bash scripts/install-local.sh
granary version
```

Standalone binaries: `bash scripts/build-granary-binary.sh` writes `dist/granary-<os>-<arch>`; install one with `GRANARY_INSTALL_FROM_DIR=dist bash scripts/install.sh`. No binaries are published to GitHub Releases for this branch.

**Calendar (optional):**

```bash
granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
granary daemon install   # background agent (macOS); or run it in a terminal: granary daemon run
```

**Daemon modes** (`daemon.autoRecord` in `~/.granary/config.json`):

- `prompt` (default): the daemon tracks events but waits for a decision; with no menubar, start with `granary record` or skip with `granary skip <event-id>`
- `on`: auto-record when a conference event starts
- `off`: calendar poll only

**Background processing** (`daemon.autoProcess`, default `true`): after stop, `granary process` runs automatically (queued). Set `false` to process manually.

## Try it (no API keys): demo pipeline

Uses built-in **demo** providers: no Mistral or OpenRouter calls. Good for install smoke tests.

```bash
granary doctor
granary import ./any-short-recording.wav "Demo meeting"   # any small audio or video file
granary process <meeting-id> --demo
granary logs <meeting-id>
granary memory search "demo"
```

## Try it (real providers)

Add keys to `~/.granary/.env`:

```bash
cat >> ~/.granary/.env <<'EOF'
GRANARY_TRANSCRIPTION_PROVIDER=mistral
MISTRAL_API_KEY=your_mistral_api_key

GRANARY_LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=your_openrouter_api_key
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
EOF

granary doctor
```

Then import any recording where people are speaking:

```bash
MEETING_ID=$(granary import ./meeting.m4a "My test")
granary process "$MEETING_ID" --dry-run   # preview stages; no API spend
granary process "$MEETING_ID"
granary logs "$MEETING_ID"
open ~/.granary/meetings/"$MEETING_ID"/analysis/notes.md
```

**Success signals in `granary logs`:** `transcribing` completed with `segmentCount > 0`, `generating_notes` completed, final `processing` completed.

**Speaker names**: diarization uses `speaker_a`, `speaker_b`. Rename when you know who spoke, then refresh notes:

```bash
granary rename-speaker "$MEETING_ID" speaker_a "Avery"
granary process "$MEETING_ID" --from notes
```

## Daily use

1. Record: `granary record "Weekly sync"` (or let the daemon auto-record with `daemon.autoRecord: on`). Check with `granary status`.
2. Stop: `granary stop`. Processing starts in the background (macOS notification on complete/fail).
3. Search: `granary memory search "budget"`.
4. Export: `granary export <id> ./notes.md --format obsidian`

**Resume / save API credits:**

| Command | When |
|---------|------|
| `granary process <id> --dry-run` | Preview plan before spending |
| `granary process <id> --from transcript` | Reuse the saved audio and transcript (re-transcribe only if missing); keeps existing timeline and notes |
| `granary process <id> --from notes` | Regenerate missing notes (e.g. after rename) |
| `granary memory reindex <id>` | Rebuild search index |

`--from` accepts `scratch` (default), `transcript` and `notes`.

## Configuration

`~/.granary/config.json` (see `granary config set …`):

```json
{
  "daemon": { "calendarIcsUrl": "...", "autoRecord": "prompt", "autoProcess": true },
  "transcription": { "provider": "mistral" },
  "llm": { "provider": "openrouter", "model": "deepseek/deepseek-v4-flash" }
}
```

`llm.systemPrompt` sets the system prompt for note generation. Keys live in `~/.granary/.env`. Shell env overrides the file.

## Commands

| Area | Commands |
|------|----------|
| Recording | `granary status`, `granary record [title]`, `granary stop`, `granary skip <event>`, `granary snooze <event>`, `granary daemon run\|install\|uninstall\|stop` |
| Library | `import`, `process [--demo\|--dry-run\|--from stage]`, `list`, `delete`, `logs`, `rename-speaker` |
| Memory | `memory search <query>`, `memory reindex <id>` |
| Ops | `export [--format obsidian\|notion\|json\|plain]`, `doctor`, `config get\|set` |

`granary --help` for the full list.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Meeting status `failed` | `granary logs <id>` |
| Missing provider key | `~/.granary/.env` or keychain; check `granary doctor` |
| `transcribing` has `segmentCount: 0` | Check `transcript.normalized.json` and the source audio |
| Daemon not running | `granary daemon run` or `granary daemon install` |

## Develop

```bash
bun test src && bun run test:coverage && bun run lint
bun run build:standalone
```

## Todo

- [ ] Wire the new app in `dictation/` to the daemon (record/stop/status)
- [ ] Meet-tab detection without calendar
- [ ] Local Whisper / offline STT provider
- [ ] Live Notion (or similar) sync beyond file export
