# Granary

Local-first meeting intelligence: a **background daemon** watches your calendar, **Granary** menubar prompts per-meeting Record/Skip, capture uses the **macOS mic indicator**, and **`granary chat --tui`** opens OpenTUI chat on demand.

Built with Bun, TypeScript, SQLite, and OpenTUI. Data stays under `GRANARY_HOME` (default `~/.granary`).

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

**Daemon auto-record modes** (`daemon.autoRecord` in config):

- `prompt` (default) — Daemon polls calendar but does not auto-record; use the menubar to Record or Skip per event
- `on` — Daemon auto-starts recording when a conference event begins
- `off` — Daemon polls calendar only; no capture or prompts

## Quick start (imported media)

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

For a successful Interhuman run, `granary logs` should show `segmenting_video` with `clipCount > 0`, `analyzing_social` with `completed` entries, and final `processing` with `socialPartial: false`.

Artifacts are written to `~/.granary/meetings/<meeting-id>/analysis/`. The most important files are `transcript.normalized.json`, `interhuman.raw.jsonl`, `social.normalized.json`, and `processing-log.jsonl`.

If you need to rerun only the social stage after changing provider keys or settings, use:

```bash
granary process <meeting-id> --from social
```

## How processing works under the hood

Granary does staged processing in `src/pipeline/process-meeting.ts`. It extracts audio from video, sends audio to transcription, plans speaker video clips from transcript timing, sends clips to Interhuman for social signals, synthesizes a timeline, generates notes with the LLM, and indexes memory for search and chat.

The social stage depends on transcript timing. If transcript segments have no usable timestamps, clip planning can produce zero clips, which means Interhuman has nothing to analyze. Granary writes stage-by-stage JSONL logs so you can see exactly where this happens.

Provider loading goes through `src/extension-api/load-extension-host.ts` and `src/extensions/built-ins.ts`. Interhuman is only used when `GRANARY_SOCIAL_PROVIDER=interhuman` and `INTERHUMAN_API_KEY` is available.

## Troubleshooting

If `granary doctor` shows `warn INTERHUMAN_API_KEY`, put the key in `~/.granary/.env` or in macOS keychain so runtime can read it outside interactive shells.

If `granary logs <meeting-id>` shows `segmenting_video` with `clipCount: 0`, transcription likely has missing or zero-length segment timing, so there are no valid clips for Interhuman upload.

If `analyzing_social` has `failed` events and `socialPartial: true`, open `analysis/processing-log.jsonl` for per-clip errors and rerun with `granary process <meeting-id> --from social` after fixing provider setup.

If processing finishes but social signals are empty, check these files together: `analysis/transcript.normalized.json`, `analysis/interhuman.raw.jsonl`, `analysis/social.normalized.json`, `analysis/processing-log.jsonl`.

Chat defaults to OpenRouter model `deepseek/deepseek-v4-flash` when OpenRouter is configured. Users can change model and system prompt without editing shell files:

```bash
granary config set llm.model openai/gpt-4o-mini
granary config set llm.systemPrompt "You are Granary, a concise meeting chief of staff."
```

The chat TUI sends recent turns as conversation history, so follow-up questions can refer to the previous exchange.

## Commands

- `granary` / `granary status` — Daemon + recording status, upcoming meetings
- `granary chat --tui` — OpenTUI chat (per-meeting or `/all`)
- `granary chat` / `chat --all` — One-shot Q&A
- `granary daemon run|install|uninstall|stop` — Background calendar + capture agent; the menubar app starts `daemon run` automatically
- `granary record` / `granary stop` / `granary skip <event-id>` — IPC to daemon
- `granary snooze <event-id> [minutes]` — Snooze calendar event (default 10m)
- `granary import` / `process` / `list` / `delete` — Meeting library
- `granary memory search` — Hybrid FTS + embedding search
- `granary logs` / `export` / `doctor` / `version` — Ops + setup
- `granary browse` / `granary open` — Legacy full meeting TUI
- `granary meet` / `config` / `import-ics` / `open-media` — Capture + config helpers

## Develop

```bash
bun test src
bun run test:coverage
bun run lint
bun run build:dmg
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
