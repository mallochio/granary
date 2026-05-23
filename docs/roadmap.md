# Granary Roadmap

> **Goal:** A local-first, terminal-native meeting assistant that feels like “supercharged Granola” — rich notes, speaker-aware transcript, optional video social intelligence, cross-meeting recall, and an extensible provider model — without cloud lock-in for your data.

**Last updated:** 2026-05-23

**Current product (default CLI):** [spec.md](./spec.md) — minimal commands + OpenTUI (`RichTuiShell`).

## Where we are today

| Capability | Status | Notes |
|------------|--------|-------|
| Import + `ffprobe` metadata | Done | MP4/MOV/M4A/MP3/WAV |
| Audio extract + Mistral Voxtral STT | Done | Speaker diarization via managed API |
| Speaker-turn clip planning + ffmpeg | Done | 750ms merge, 500ms padding, 3s min, 120s max |
| Interhuman social (optional) | Done | Per-clip retries, partial failure, concurrency cap |
| Timeline + notes + chat | Done | Cautious prompts; `chat.jsonl` at meeting root |
| Cross-meeting memory | **Done** | FTS5 + local vector similarity + MMR rerank (`hybridMemorySearch`) |
| OpenTUI | **Done** | `granary` / `granary open`; library Select, tabbed screens, chat input |
| Live recording | Stub | macOS-only hint; import is the supported path |
| Extension API | Done | Demo + Mistral + OpenRouter + Interhuman built-ins |

**Test bar:** `bun test apps/tui/src` — 144+ tests; `bun run test:coverage` requires ≥80% line coverage.

**Canonical docs:** [spec.md](./spec.md), [granary-storage-format.md](./granary-storage-format.md) (v1.1). Architecture history: [typescript-opentui-rewrite-plan.md](./typescript-opentui-rewrite-plan.md).

---

## Product north star

1. **Timeline-first** — Every artifact is a timestamped fact on one meeting timeline (transcript rows, linked social signals, note sections, chat citations).
2. **Honest video intelligence** — Social signals are interpretations with attribution caveats, not ground truth.
3. **Local data, pluggable brains** — Files + SQLite under `GRANARY_HOME`; providers swapped via env + `config.json`.
4. **Terminal-native** — Fast text UI, cross-meeting search, batch processing — not a desktop video editor.

---

## Phase A — Interactive TUI (Granola-like browsing) ✅

**Outcome:** `granary open <id> [screen]` feels like using an app, not dumping debug text.

**Status:** Implemented — `granary open` / default `granary` TUI (see [spec.md](./spec.md)).

| Work item | Detail |
|-----------|--------|
| A1. OpenTUI on Linux CI | Optional `@opentui/core-linux-x64` devDep; smoke test real render path |
| A2. Screen router | Meetings list → overview → transcript / social / notes / chat / settings |
| A3. Keyboard navigation | j/k, Tab, Enter; focusable panes; scroll regions |
| A4. Live chat input | Inline prompt in chat screen; append to `chat.jsonl` |
| A5. Signal badges on transcript | Render `linkedSignalIds` with probability + caveat tooltips |
| A6. Attribution UX | Surface `socialAnalysisPartial`, per-clip failures, quality warnings |

**Exit criteria:** User can browse a processed meeting and send one chat message without leaving the TUI.

---

## Phase B — Memory that feels “semantic” ✅

**Outcome:** Cross-meeting recall improves notes and chat quality beyond title/keyword luck.

**Status:** Implemented — `hybridMemorySearch`, note-section chunking, MMR, wired into `memory search`, `chat --all`, and notes generation.

| Work item | Detail |
|-----------|--------|
| B1. Hybrid retrieval | FTS5 + optional local embeddings (e.g. sqlite-vec or provider embeddings) |
| B2. Chunking strategy | Index transcript segments, note sections, and social signal summaries separately |
| B3. Rerank / MMR | Dedupe near-duplicate hits across meetings |
| B4. Chat context builder | Use retrieval scores in `granary chat --all` and per-meeting chat |
| B5. Notes generation context | Pull top-k memory snippets when generating `notes.md` |
| B6. `granary delete` + memory GC | Remove FTS rows when meeting deleted (partially implemented for files) |

**Exit criteria:** `granary memory search` and `granary chat --all` consistently surface relevant segments from older meetings in integration tests (fixture corpus).

---

## Phase C — Pipeline polish and scale ✅

**Outcome:** Realistic 60–90 minute meetings process reliably with clear progress.

**Status:** Implemented — clip caps (50), social clip cache, `granary logs` progress line, resume matrix tests.

| Work item | Detail |
|-----------|--------|
| C1. Clip count caps | Configurable max clips per meeting; prioritize longest turns |
| C2. Response caching | Hash clip bytes → skip re-upload to Interhuman |
| C3. Progress TUI / CLI | Stage % from `processing-log.jsonl`; ETA hints |
| C4. Resume matrix | Document and test all `--from` combinations |
| C5. Audio-only fast path | Skip video stages; still index transcript memory |
| C6. Flaky test hardening | Isolate parallel `mkdtemp` tests (e.g. raw social JSONL) |

**Exit criteria:** Process a 1-hour fixture end-to-end in demo mode; resume from `social` without duplicate raw JSONL lines.

---

## Phase D — Extensibility and distribution ✅

**Outcome:** Third parties can add providers without forking core.

**Status:** Implemented — `EXTENSION_API_VERSION`, `GRANARY_EXTENSIONS`, doctor provider listing, Deepgram adapter, `bun run build:standalone`.

| Work item | Detail |
|-----------|--------|
| D1. Published extension contract | Stable `GranaryExtensionAPI` types + versioning |
| D2. External extension load | `GRANARY_EXTENSIONS` path or `~/.granary/extensions/` |
| D3. Provider discovery in `doctor` | List registered providers and missing keys |
| D4. Standalone binary releases | Bun compile per platform; document ffmpeg dependency |
| D5. Deepgram / ElevenLabs adapters | Alternate STT behind same `TranscriptionProvider` |

**Exit criteria:** Sample extension registers a noop STT provider and appears in `granary doctor`.

---

## Phase E — Optional product expansions ✅

Implemented CLI foundations:

- **`granary open-media <id> [--at 00:13:42]`** — prints/runs ffplay or macOS open.
- **`granary import-ics <file.ics> [media-path]`** — parses SUMMARY/ATTENDEE metadata.
- **`granary export <meeting-id> <output.md>`** — Markdown bundle export.
- **Ethics panel** — `help` screen in TUI (`ETHICS_PANEL_LINES`).
- **Live capture** — still macOS stub only (unchanged).

---

## Suggested implementation order

```text
A (interactive TUI)  →  B (hybrid memory)  →  C (scale/polish)  →  D (extensions)
```

**Rationale:** Users feel product value from browsing and chat first; memory quality multiplies that; scale matters once real meetings land; extensions last when the host API is proven.

---

## Metrics for autoresearch / agents

| Metric | Command |
|--------|---------|
| Failing tests (minimize) | `bun test apps/tui/src` |
| Tests passed (maximize) | same |
| Demo pipeline smoke | `granary process <id> --demo` on fixture import |

---

## Out of scope (unchanged)

- Native Swift app changes in `legacy/` (preserve only).
- Per-face identity tracking.
- In-terminal video playback.
- Committed API keys or live Interhuman without user key.
