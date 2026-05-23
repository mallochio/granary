# Granary

Terminal-first meeting intelligence: import recordings, process with AI (transcript, notes, optional social signals), browse in **OpenTUI**, search across meetings locally.

Built with Bun, TypeScript, SQLite, and OpenTUI. Data stays under `GRANARY_HOME` (default `~/.granary`).

## Install

**From a release** (no Bun required): download the archive for your platform from [GitHub Releases](https://github.com/mallochio/granary/releases), extract, and put `granary` on your `PATH`:

```bash
# Example: macOS arm64
tar -xzf granary-macos-arm64.tar.gz
chmod +x granary-macos-arm64
sudo mv granary-macos-arm64 /usr/local/bin/granary
granary version
granary doctor
```

**From source** (developers):

```bash
bun install && bun link
granary version
```

**macOS app bundle** (optional): `bun run build:dmg` — builds `dist/Granary.app` and `dist/Granary-ts.dmg` via `scripts/build-granary-binary.sh`, `scripts/build-granary-app.sh`, `scripts/make-granary-dmg.sh`.

Tagged pushes matching `v*` run [`.github/workflows/release.yml`](.github/workflows/release.yml) (tests, coverage gate, compiled binaries + checksums).

Local release smoke: `bun run smoke:binary` (compile + `version` + `doctor`).

## Quick start

```bash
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
| `granary meet` / `config` / `import-ics` / `open-media` | Capture, config, calendar import, media playback |

**macOS capture:** `granary meet start` needs microphone access (prompted via `Granary.app` or Terminal). Use `granary meet stop` then `granary process <id>`.
| `granary version` | Print installed version |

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
