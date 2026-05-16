# Granary

Granary is a TypeScript/OpenTUI meeting analysis app: a terminal-native Granola-style assistant that imports meeting recordings, diarizes speakers, prepares single-speaker video clips for Interhuman social-signal analysis, synthesizes a meeting timeline, generates notes, and supports chat over the meeting.

The previous Swift/OpenOats implementation lives in `legacy/`.

## Quick start

```bash
bun install
bun test
bun apps/tui/src/cli/index.ts doctor
bun apps/tui/src/cli/index.ts import ./meeting.mp4 "Planning"
bun apps/tui/src/cli/index.ts open
```

## Commands

- `granary import <media-path> [title]` — Import a meeting recording
- `granary process <meeting-id> [--demo]` — Process a meeting (use `--demo` for local/no-API mode)
- `granary open [meeting-id]` — Open the TUI or a specific meeting
- `granary doctor` — Check system dependencies and configuration

## Environment Variables

- `INTERHUMAN_API_KEY` — API key for Interhuman social signal analysis
- `ASSEMBLYAI_API_KEY` — API key for transcription/diarization
- `OPENROUTER_API_KEY` — API key for LLM (notes/chat)
- `GRANARY_HOME` — Custom storage directory (default: `~/.granary`)

## Demo Mode

Use `--demo` flag to process meetings locally without external APIs:

```bash
granary process <meeting-id> --demo
```

Demo mode uses built-in providers that return sample data without making network requests.

## Status

The TypeScript rewrite is under active TDD development. Key implemented features:

- Media import with ffprobe metadata extraction
- Processing pipeline with stage tracking and failure metadata
- Speaker clip planning with merge gaps and padding
- Social signal analysis with timestamp remapping
- Timeline synthesis with social signal badges
- Notes generation with cautious social signal language
- Chat persistence with timestamp-cited answers
- Meeting detail model supporting all processing states

Interhuman live integration is intentionally not verified until an API key is provided.

## Architecture

- `apps/tui/src/` — Main TypeScript application
  - `cli/` — Command-line interface
  - `pipeline/` — Processing pipeline stages
  - `tui/` — Terminal UI rendering models
  - `providers/` — Provider interfaces and implementations
  - `extensions/` — Extension registry and built-in extensions
  - `storage/` — File-based meeting storage
- `legacy/` — Previous Swift/OpenOats implementation (preserved, do not delete)
