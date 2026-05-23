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

### 3. Import a meeting

Import an existing meeting video or audio file:
```bash
granary import /path/to/meeting.mp4 "Product Sync"
```

### 4. Process Meeting

Kick off the AI processing pipeline (extracts audio, transcribes via Mistral Voxtral Mini, segments video, analyzes social signals via Interhuman, generates notes via OpenRouter, and indexes to SQLite memory):
```bash
granary process <meeting-id>
```
*(Append `--demo` to run a mocked pipeline without hitting real APIs)*

### 5. Explore in the terminal UI

Launch the OpenTUI browser (meeting list, transcript, notes, social signals, and in-meeting chat):
```bash
granary
# or
granary open
```

Use `granary open <meeting-id> --print` for a plain-text snapshot (scripts and CI).

Search indexed memory:
```bash
granary memory search "Q3 roadmap"
```

## Desktop release (TypeScript)

GitHub Releases publish standalone Bun-compiled binaries (optional `Granary.app` / DMG on macOS). See [CONTRIBUTING.md](CONTRIBUTING.md).

## Documentation

- [Desktop product plan](docs/product-desktop-plan.md)
- [Extensions (API v2)](docs/extensions.md)
- [Roadmap](docs/roadmap.md)
- [Provider Configuration](docs/provider-setup.md)
- [Recording Guide](docs/recording.md)
- [Memory & Privacy](docs/memory-and-privacy.md)
- [Storage Format](docs/granary-storage-format.md)
- [Architecture Plan](docs/typescript-opentui-rewrite-plan.md)
