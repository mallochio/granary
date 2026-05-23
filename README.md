# Granary

Granary is a terminal-first meeting intelligence app. It records, imports, and processes meetings using AI to generate high-quality notes, track social and emotional signals, and let you chat with indexed memory of past conversations (SQLite FTS keyword search today; hybrid semantic retrieval is on the [roadmap](docs/roadmap.md)). 

It is built locally-first using TypeScript, Bun, SQLite, and OpenTUI.

## Getting Started

### 1. Installation

Download the latest standalone executable from [GitHub Releases](https://github.com/davebcn87/granary/releases). Extract the tarball and add the binary to your PATH.

Alternatively, to run from source:
```bash
bun install
bun link
```

### 2. Provider Setup

Granary relies on external API providers to transcribe audio, analyze social signals, and generate notes. Run the following to check your current setup:
```bash
granary doctor
```

Copy the `.env.example` file to your `GRANARY_HOME` (default: `~/.granary/`) as `.env` and fill in your keys. See [Provider Setup](docs/provider-setup.md) for more details.

### 3. Record or Import

*(Note: Live recording is experimental. We recommend importing existing meeting recordings for the best experience).*

Start recording your microphone locally using FFMPEG:
```bash
granary record "Product Sync"
```

Or import an existing meeting video/audio file (recommended MVP path):
```bash
granary import /path/to/meeting.mp4 "Product Sync"
```

### 4. Process Meeting

Kick off the AI processing pipeline (extracts audio, transcribes via Mistral Voxtral Mini, segments video, analyzes social signals via Interhuman, generates notes via OpenRouter, and indexes to SQLite memory):
```bash
granary process <meeting-id>
```
*(Append `--demo` to run a mocked pipeline without hitting real APIs)*

### 5. Explore in Terminal

Open the interactive OpenTUI dashboard:
```bash
granary open
```

Query across all your past meetings using local SQLite FTS memory:
```bash
granary memory search "Q3 roadmap"
```

Chat with the LLM using retrieved context from all your meetings:
```bash
granary chat --all "What decisions did we make about the dashboard?"
```

## Meet / Teams workflow (macOS)

Record a live call (mic + system audio; optional `--video` for screen capture), then auto-process:

```bash
granary meet watch ~/calendar.ics    # upcoming events from exported calendar
granary meet start "Product sync"    # start capture
granary meet stop                    # finalize + run pipeline
```

For cloud recordings, use `granary import` as before.

## Desktop release (TypeScript)

GitHub Releases publish **Granary-ts.dmg** (Bun-compiled CLI in `Granary.app`). See [CONTRIBUTING.md](CONTRIBUTING.md) and `bun run build:dmg` on macOS.

## Documentation

- [Desktop product plan](docs/product-desktop-plan.md)
- [Extensions (API v2)](docs/extensions.md)
- [Roadmap](docs/roadmap.md)
- [Provider Configuration](docs/provider-setup.md)
- [Recording Guide](docs/recording.md)
- [Memory & Privacy](docs/memory-and-privacy.md)
- [Storage Format](docs/granary-storage-format.md)
- [Architecture Plan](docs/typescript-opentui-rewrite-plan.md)
