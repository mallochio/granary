# Granary

Terminal-first meeting intelligence: import recordings, process with AI (transcript, notes, optional social signals), browse in **OpenTUI**, search across meetings locally.

Built with Bun, TypeScript, SQLite, and OpenTUI. Data stays under `GRANARY_HOME` (default `~/.granary`).

## Quick start

```bash
bun install && bun link          # or use a release binary
granary doctor                   # ffmpeg + API keys
granary import ./meeting.mp4 "Sync"
granary process <meeting-id> --demo
granary open <meeting-id>
```

Configure providers: copy `.env.example` → `~/.granary/.env`. Full setup, CLI reference, storage format, and roadmap are in **[docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)**.

## Commands

| Command | Description |
|---------|-------------|
| `granary` / `granary open` | Interactive TUI |
| `granary import` | Add a meeting from media |
| `granary process` | Transcribe, analyze, index |
| `granary memory search` | Search all meetings |
| `granary chat` / `chat --all` | Per-meeting or cross-meeting Q&A |
| `granary logs` / `export` | Processing log and markdown export |
| `granary list` / `delete` / `doctor` | Manage meetings and setup |

## Repository layout

```
src/          Application code (CLI, TUI, pipeline, storage)
examples/     Sample extensions
scripts/      Build and coverage tooling
docs/         PROJECT_SPEC.md (canonical documentation)
legacy/       Historical Swift reference (do not delete)
```

## Develop

```bash
bun test src
bun run test:coverage
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
