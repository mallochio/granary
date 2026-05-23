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

Configure providers: copy `.env.example` → `~/.granary/.env`. Details in [docs/provider-setup.md](docs/provider-setup.md).

## Commands

| Command | Description |
|---------|-------------|
| `granary` / `granary open` | Interactive TUI |
| `granary import` | Add a meeting from media |
| `granary process` | Transcribe, analyze, index |
| `granary memory search` | Search all meetings |
| `granary list` / `delete` / `doctor` | Manage meetings and setup |

Full reference: **[docs/spec.md](docs/spec.md)**.

## Docs

- [spec.md](docs/spec.md) — CLI, TUI keys, scope
- [provider-setup.md](docs/provider-setup.md) — API keys
- [granary-storage-format.md](docs/granary-storage-format.md) — On-disk layout
- [memory-and-privacy.md](docs/memory-and-privacy.md) — What leaves your machine
- [extensions.md](docs/extensions.md) — Provider plugins
- [roadmap.md](docs/roadmap.md) — Engineering phases
- [rich-tui-plan.md](docs/rich-tui-plan.md) — TUI next steps

## Develop

```bash
bun test apps/tui/src
bun run test:coverage
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
