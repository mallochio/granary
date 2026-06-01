# Changelog

All notable changes are documented here. Version numbers follow [package.json](package.json) and git tags `v*`.

## [Unreleased]

## [0.3.0] - 2026-06-01

### Added

- **Menubar processing status** — agenda shows `(Processing…)`, `(Failed)`, `(Imported)` for calendar-linked meetings
- **Process notifications** — macOS Notification Center on pipeline complete/fail (console log on Linux)
- **`granary process --dry-run`** — stage plan and clip estimate without API calls or writes
- **Structured export** — `granary export <id> <path> [--format obsidian|notion|json|plain]`
- **`granary memory reindex <id>`** — re-index memory; rename-speaker triggers reindex for processed meetings
- **`daemon.autoProcess`** config — disable background processing after capture
- **Background process queue** — serializes post-capture `process` jobs
- **`social.enabled` config** — skip Interhuman for audio-only or when disabled
- **Smarter clip cap** — rank clips by word/segment informativeness when over `maxClipsPerMeeting`
- **Chat citations** — prompts require `[MM:SS]` timestamps when citing meeting content

### Fixed

- CI: Biome lint cleanups; `shellcheck` on macOS runners with `-S error` for install script

## [0.2.2] - 2026-05-27

### Fixed

- Properly sign the final `Granary.app` bundle during DMG builds so macOS no longer reports the app as damaged
- DMG background image now renders sharply (direct SVG → PNG conversion instead of thumbnail generation)

## [0.2.1] - 2026-05-27

### Added

- **`scripts/install.sh`**: one-liner install from GitHub Releases (`curl … | bash`); macOS DMG + auto-install CLI, Linux CLI; checksum verification; optional `--with-daemon` and `--install-ffmpeg`
- **`scripts/install-local.sh`**: developer install — symlinks `granary` CLI to `~/.local/bin`
- **`scripts/build-release.sh`**: unified build — menubar + embedded CLI + DMG
- Styled DMG background with drag-to-Applications guidance
- Top-level `granary --help` / `granary -h` / `granary help`

### Changed

- **DMG-first distribution**: `Granary.app` is the primary artifact; CLI binary embedded in app bundle Resources
- **Menubar icon**: custom wheat glyph replaces text title
- **Auto-install CLI**: menubar app installs `granary` to `~/.local/bin` on first launch
- `install.sh` downloads DMG on macOS (no longer needs separate CLI + menubar archives)
- `release.yml` publishes the DMG release artifact
- Daemon creates `GRANARY_HOME` before binding `granary.sock`

### Removed

- Redundant CI workflow `test.yml` (covered by `ci.yml`)
- Dead code: legacy `parse-cli`, plain TUI stack (`opentui-surface`, `render-meeting`, etc.), superseded `pipeline/chat*`, `load-external-extensions`, `recording/` module, unused provider stubs, `rich-opentui-mount`, `docs-check`

### Internal

- Internal refactor: unified CLI runtime (`buildGranaryRuntime` only); deleted duplicate `build-runtime.ts`
- Table-driven CLI routing via `command-routes.ts`
- Daemon tick logic extracted to pure `resolveTickAction`; IPC dispatch uses handler map
- TUI session effects consolidated in `session-effects.ts`
- Memory search CLI output resolves meeting titles via `format-memory-search.ts`
- Shared `parseTimestampMs` utility for media timestamp parsing
- Test count: 189; coverage ~85%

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
- Menubar included in release artifacts as DMG (`Granary-*.dmg`)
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
