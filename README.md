# Granary

Local-first meeting intelligence: a **background daemon** watches your calendar, **GranaryMenubar** prompts per-meeting Record/Skip, capture uses the **macOS mic indicator**, and **`granary chat --tui`** opens OpenTUI chat on demand.

Built with Bun, TypeScript, SQLite, and OpenTUI. Data stays under `GRANARY_HOME` (default `~/.granary`).

## Install

**One-liner** (macOS: CLI + menubar; Linux: CLI only; no Bun required):

```bash
curl -fsSL https://raw.githubusercontent.com/mallochio/granary/main/scripts/install.sh | bash
```

Installs to `~/.local/bin/granary` and `/Applications/GranaryMenubar.app` on macOS. Options: `bash -s -- --help`, `--cli-only`, `--with-daemon`, `--install-ffmpeg`. Pin a version: `GRANARY_VERSION=v0.2.0`.

**After install** (calendar + daemon):

```bash
granary config set daemon.calendarIcsUrl "<your-google-calendar-private-ics-url>"
granary daemon install
```

**From source** (developers):

```bash
bun install && bun link
granary version
```

### Advanced / manual install

Download archives from [GitHub Releases](https://github.com/mallochio/granary/releases):

```bash
tar -xzf granary-macos-arm64.tar.gz
chmod +x granary-macos-arm64
mv granary-macos-arm64 ~/.local/bin/granary
granary version
granary doctor
```

Menubar from release: extract `GranaryMenubar-macos.tar.gz` to `/Applications/`.

While recording, use the **system microphone indicator**. Stop from the menubar or `granary stop`.

**Daemon auto-record modes** (`daemon.autoRecord` in config):

| Mode | Behavior |
|------|----------|
| `prompt` (default) | Daemon polls calendar but does not auto-record; use the menubar to Record or Skip per event |
| `on` | Daemon auto-starts recording when a conference event begins |
| `off` | Daemon polls calendar only; no capture or prompts |

## Quick start (imported media)

```bash
granary doctor
granary import ./meeting.mp4 "Sync"
granary process <meeting-id> --demo
granary chat --tui
```

Configure providers: copy `.env.example` → `~/.granary/.env`. Full reference: **[docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)**.

## Commands

| Command | Description |
|---------|-------------|
| `granary` / `granary status` | Daemon + recording status, upcoming meetings |
| `granary chat --tui` | OpenTUI chat (per-meeting or `/all`) |
| `granary chat` / `chat --all` | One-shot Q&A |
| `granary daemon run\|install\|uninstall\|stop` | Background calendar + capture agent |
| `granary record` / `granary stop` / `granary skip <event-id>` | IPC to daemon |
| `granary snooze <event-id> [minutes]` | Snooze calendar event (default 10m) |
| `granary import` / `process` / `list` / `delete` | Meeting library |
| `granary memory search` | Hybrid FTS + embedding search |
| `granary logs` / `export` / `doctor` / `version` | Ops + setup |
| `granary browse` / `granary open` | Legacy full meeting TUI |
| `granary meet` / `config` / `import-ics` / `open-media` | Capture + config helpers |

## Develop

```bash
bun test src
bun run test:coverage
bun run lint
```

See [CONTRIBUTING.md](CONTRIBUTING.md).
