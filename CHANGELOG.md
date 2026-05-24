# Changelog

All notable changes are documented here. Version numbers follow [package.json](package.json) and git tags `v*`.

## [Unreleased]

### Added

- **TUI test harness** (`src/tui/tui-test-harness.ts`) and integration tests for chat, browse shell, and OpenTUI drives (`onTestDrive`)
- **`bun run test:tui`**, **`bun run smoke:tui`**, **`scripts/tui-smoke.sh`**, **`scripts/tui-demo-fixture.ts`**, **`docs/TUI_SMOKE_CHECKLIST.md`**
- **`scripts/install.sh`**: one-liner install from GitHub Releases (`curl … | bash`); macOS CLI + menubar, Linux CLI; checksum verification; optional `--with-daemon` and `--install-ffmpeg`
- **`granary status`**: auto-record mode, calendar config/error lines, macOS daemon install hint, TUI hint
- **`granary doctor`**: TTY availability hint for OpenTUI commands

### Removed

- Redundant CI workflow `test.yml` (covered by `ci.yml`)
- Dead code: legacy `parse-cli`, plain TUI stack (`opentui-surface`, `render-meeting`, etc.), superseded `pipeline/chat*`, `load-external-extensions`, `recording/` module, unused provider stubs, `rich-opentui-mount`, `docs-check`

### Changed

- Internal refactor: unified CLI runtime (`buildGranaryRuntime` only); deleted duplicate `build-runtime.ts`
- Table-driven CLI routing via `command-routes.ts`
- Daemon tick logic extracted to pure `resolveTickAction`; IPC dispatch uses handler map
- TUI session effects consolidated in `session-effects.ts`
- Memory search CLI output resolves meeting titles via `format-memory-search.ts`
- Shared `parseTimestampMs` utility for media timestamp parsing
- Daemon persists `lastCalendarError` in `daemon-state.json` when calendar ICS fetch fails
- Clearer message when starting capture while already recording
- Pipeline raw-social tests run serially (`test:pipeline`) to avoid flake under parallel runs

No user-facing CLI behavior changes.

## [0.2.0] - 2026-05-23

### Added

- Background **`granary daemon`** with Unix socket IPC, calendar ICS polling, per-event skip/record state
- **`GranaryMenubar.app`** (macOS): upcoming meetings, Record / Don't record / Snooze, Stop, Open chat, Quit
- **`granary chat --tui`**: on-demand OpenTUI chat-only interface
- **`granary status`**, **`granary stop`**, **`granary skip`**, **`granary snooze`**, **`granary record`** (daemon IPC)
- Per-event snooze: daemon respects `snoozeUntil`, re-prompts after snooze expires (default 10m)
- Conference-link detection in calendar ICS (`meet.google.com`, Zoom, Teams, …)
- `active-capture.json` + `daemon-state.json` under `GRANARY_HOME`
- Default `granary` (no args) shows status; legacy meeting browser via `granary browse`
- Menubar included in release artifacts (`GranaryMenubar-macos.tar.gz`)
- Menubar compile check in CI (macOS job)
- Daemon/IPC integration tests, chat-opentui tests (189 total, up from 170)
- Deprecation notice for legacy `granary browse` TUI

## [0.1.0] - 2026-05-23

### Added

- Default CLI: import, process, list, delete, doctor, memory search, chat, logs, export
- TUI cross-meeting chat (`a` scope toggle, `/all` prefix, memory sources)
- `granary version` command
- Default CLI: `meet`, `config`, `import-ics`, `open-media`; gated `record`
- Release binaries via GitHub Actions (macOS arm64/x64, Linux x64)
- Full-repo Biome lint in CI
