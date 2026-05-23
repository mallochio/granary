# Granary Desktop Product Plan

> **Goal:** Ship a GitHub DMG, Granola-style meeting connect (Meet/Teams/Zoom via system audio), video analysis pipeline, Pi-like extensions, and strict CI — while keeping core minimal and hackable.

**Status:** Implemented on branch `cursor/product-desktop-phases-2f15` (phases 1–4).

---

## How Granola works (reference)

| Layer | Behavior |
|--------|----------|
| No meeting bot | Runs on Mac; captures mic + system audio |
| Calendar | Google/Microsoft → upcoming meetings, end times |
| Start | User confirms via notification / note |
| Detection | Calendar reminder, mic-in-use for ad-hoc calls |
| Stop | Manual, inactivity, calendar end |
| Output | Transcript + AI notes |

**Granary adds:** post-call **video** pipeline (speaker clips → optional Interhuman → timeline + notes).

---

## Architecture

```text
macOS menu bar / CLI (granary meet)
  → calendar + detector + ffmpeg capture
  → granary import + granary process
  → extension hooks (Notion, etc.)
  → memory.db + TUI
```

Core stays in `apps/tui/src`. Capture/daemon in `apps/meet-agent/`. Extensions in `~/.granary/extensions/` and `examples/`.

---

## Phase 1 — DMG + installable binary

- `bun build --compile` → `dist/granary`
- `Granary.app` bundle with binary + `Info.plist`
- `.github/workflows/release-granary-dmg.yml`
- CI: test, coverage ≥80%, typecheck, lint

**Exit:** Release DMG runs `granary doctor`.

---

## Phase 2 — Granola-like meeting connect (macOS-first)

- `granary meet watch` — calendar poll + notifications (file/ICS + macOS EventKit script)
- `granary meet start [title]` / `granary meet stop` — ffmpeg mic+system capture
- Stop → auto `import` + `process`
- `capture.json` metadata sidecar

**Exit:** Record a call without manual import path.

---

## Phase 3 — Extension API v2 (Pi-inspired)

- `EXTENSION_API_VERSION = 2`
- `granary.on("meeting.imported" | "meeting.processing.stage" | "meeting.processed" | "meeting.failed")`
- `granary.registerExporter(id, { export })`
- Discovery: `~/.granary/extensions/*.ts` + `GRANARY_EXTENSIONS`
- Example: `examples/notion-extension/`

**Exit:** Sample exporter runs on `meeting.processed` in tests.

---

## Phase 4 — CI / quality

- Unified `ci.yml`: test, coverage, typecheck, biome lint, demo smoke
- Required checks documented in CONTRIBUTING.md
- Release workflow attaches TS DMG (optional notarize secrets)

---

## Decisions (locked for v1)

1. **DMG ships TS `granary`** (legacy Swift DMG workflow unchanged until deprecated in README).
2. **macOS-first** for `meet`; Linux gets file-calendar + import path only.
3. **Post-call transcription** (existing Mistral pipeline), not live STT in v1.
4. **Video:** screen/window capture optional flag on `meet start --video`; default audio-only for reliability.

---

## Out of scope (v1)

- Windows menu bar app
- In-call real-time transcript UI
- Official Notion OAuth in core (extension only)
