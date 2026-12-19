# Changelog

All notable changes are documented here. Versions follow git tags `v*`.

## [Unreleased]

### Changed

- **Granary is a Mac app built on Blurt** (`dictation/`). Dictation, meeting recording and transcription, notes, the memory index and search all run in Swift inside the app, on an OpenAI-compatible endpoint (Mistral by default). The app reads `~/.granary/meetings` in place and keeps its own meetings and index in Application Support.

### Removed

- **The TypeScript CLI and pipeline**: `src/`, every `granary` command, the daemon and its IPC, the Bun build, install and smoke scripts, `package.json`, the extension API and its examples, `docs/PROJECT_SPEC.md`, and the TypeScript CI workflow. Their replacements: Record, auto-record and the menu bar's Record/Skip for `record`/`stop`/`skip`/`daemon`; the Meetings window for `notes`, `memory search` and `status`; dropping a file on the main window for `import`; EventKit for `import-ics`. Without a replacement: `export`, `snooze`, `speaker rename`, `delete`, `doctor`, `logs` and `open-media`. The CLI last exists at `46f4caf` on `main`.


### Removed

The `v0.3.0` tag and release are the way back to the TUI, chat, social-signal analysis, the menubar app and video capture. The visual-frame and presentation analysis was never released; it last exists at commit `06284309` on `main`.

- **TUI** — `src/tui/`, the `@opentui/core` dependency, `granary open` (TUI and `--print`), `granary browse`, `granary chat --tui`, and the `open` package script
- **Chat** — the `granary chat` command (`<meeting-id> <query>` and `--all <query>`) and its prompt builder; cross-meeting lookup is `granary memory search`. `llm.systemPrompt` now only sets the notes system prompt and no longer defaults to the chat prompt
- **Interhuman social-signal analysis** — the Interhuman provider and extension, the social analysis provider slot in the extension API (`registerSocialAnalysisProvider`), speaker clip planning, speaker tile detection/tracking/cropping, the social stage and its log stages (`segmenting_video`, `analyzing_social`, tile stages), `social_signal` timeline events, the "Social & Engagement Observations" notes section, social signals in memory indexing, the `social` and `interhuman` config sections, `GRANARY_SOCIAL_PROVIDER` / `INTERHUMAN_API_KEY`, the Interhuman doctor checks, and `process --from social` (now rejected with a list of the valid stages: `scratch`, `transcript`, `notes`)
- **Visual frames and presentation analysis** — frame extraction and curation, presentation segment detection, slide decks, presentation vision analysis, the vision provider slot in the extension API (`registerVisionLlmProvider`) with the OpenRouter and demo vision providers, frame embeds and the "Presentation & Slides" section in notes, the `presentation` config section, `OPENROUTER_VISION_MODEL`, `scripts/eval-frame-curation.ts`, and `docs/PRESENTATION_ANALYSIS.md`
- **Video capture** — `daemon.captureVideo`, `granary meet start --video`, and the screen-capture ffmpeg input; recordings are audio only. Importing a video file still works and uses its audio track
- **Menubar app and DMG** — `macos/GranaryMenubar/`, the app/icon/DMG/notarize/release build scripts, the `build:menubar` and `build:dmg` package scripts, and the `release.yml` and `release-granary-dmg.yml` workflows. Until the new app in `dictation/` is wired to the daemon, record with `granary record` / `granary stop` and check `granary status`

### Changed

- `scripts/install.sh` installs only the CLI binary, from a local `dist/` built by `scripts/build-granary-binary.sh` (`GRANARY_INSTALL_FROM_DIR`)
- Meetings processed by older versions keep loading: leftover social, frame, presentation and chat artifacts are ignored, and regenerating notes keeps only transcript events from an old `timeline.json`
- `granary export` no longer rewrites `frames/` image paths in notes; the Notion format uses a default icon for section kinds it does not know (old `presentation` and social sections)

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
