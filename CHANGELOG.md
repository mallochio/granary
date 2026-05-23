# Changelog

All notable changes are documented here. Version numbers follow [package.json](package.json) and git tags `v*`.

## [Unreleased]

## [0.2.0] - 2026-05-23

### Added

- Background **`granary daemon`** with Unix socket IPC, calendar ICS polling, per-event skip/record state
- **`GranaryMenubar.app`** (macOS): upcoming meetings, Record / Don't record, Stop, Open chat, Quit
- **`granary chat --tui`**: on-demand OpenTUI chat-only interface
- **`granary status`**, **`granary stop`**, **`granary skip`**, **`granary record`** (daemon IPC)
- Conference-link detection in calendar ICS (`meet.google.com`, Zoom, Teams, …)
- `active-capture.json` + `daemon-state.json` under `GRANARY_HOME`
- Default `granary` (no args) shows status; legacy meeting browser via `granary browse`
- Menubar included in release artifacts (`GranaryMenubar-macos.tar.gz`)
- Menubar compile check in CI (macOS job)

## [0.1.0] - 2026-05-23

### Added

- Default CLI: import, process, list, delete, doctor, memory search, chat, logs, export
- TUI cross-meeting chat (`a` scope toggle, `/all` prefix, memory sources)
- `granary version` command
- Default CLI: `meet`, `config`, `import-ics`, `open-media`; gated `record`
- Release binaries via GitHub Actions (macOS arm64/x64, Linux x64)
- Full-repo Biome lint in CI
