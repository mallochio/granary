# Presentation analysis — phased plan

Granary Phase 1 (shipped on `cursor/presentation-rich-notes-c9c1`) extracts **sparse JPEG frames** and embeds them in notes. This document plans **Phases 2–6** so they can be implemented in one branch: detect full presentations, build slide decks, analyze them with a **multimodal LLM** (e.g. Gemini Flash via OpenRouter), optionally enrich with **past meeting memory**, and merge results into notes/exports.

## Configuration (`config.json`)

All behavior is controlled under `presentation` (see `src/config/presentation-config.ts`).

| Key | Values | Meaning |
|-----|--------|---------|
| `presentation.mode` | `off` \| `frames_only` \| `deck` \| `deck_with_memory` | Pipeline depth |
| `presentation.vision.provider` | `openrouter` \| `google` \| `demo` | Multimodal backend |
| `presentation.vision.model` | OpenRouter model id | e.g. `google/gemini-2.5-flash-preview` |
| `presentation.detection.*` | thresholds | When a “presentation block” starts/ends |
| `presentation.deck.*` | max slides, dedupe | Slide list from video |
| `presentation.memory.enabled` | boolean | Hybrid search for prior context |
| `presentation.limits.*` | caps | Cost/latency guards |

### Example: full deck analysis with memory

```json
{
  "presentation": {
    "mode": "deck_with_memory",
    "vision": {
      "provider": "openrouter",
      "model": "google/gemini-2.5-flash-preview"
    },
    "memory": {
      "enabled": true,
      "maxSnippets": 5
    },
    "deck": {
      "maxSlides": 30,
      "preferContentCrop": true
    }
  }
}
```

Env: `OPENROUTER_API_KEY` (same as text LLM unless `presentation.vision.apiKeyEnv` overrides).

### Mode matrix

| mode | Frames (Phase 1) | Segment detection | Deck build | Vision LLM | Memory in vision prompt |
|------|------------------|-------------------|------------|------------|-------------------------|
| `off` | skip | — | — | — | — |
| `frames_only` | yes | no | no | no | no |
| `deck` | yes | yes | yes | yes | no |
| `deck_with_memory` | yes | yes | yes | yes | yes |

Text notes can stay on DeepSeek/OpenRouter; **vision uses a separate provider** so you can pair cheap text + capable multimodal.

---

## Architecture (end state)

```mermaid
flowchart TB
  subgraph phase1 [Phase 1 - shipped]
    V[video] --> FC[frame candidates]
    FC --> FR[analysis/frames/*.jpg]
    FR --> MAN[frames.manifest.json]
  end

  subgraph phase2 [Phase 2 - segments]
    TX[transcript + timeline] --> DET[detect presentation segments]
    DET --> SEG[presentation.segments.json]
  end

  subgraph phase3 [Phase 3 - deck]
    SEG --> DED[deduplicate frames → slides]
    DED --> DECK[presentation.deck.json]
  end

  subgraph phase4 [Phase 4 - vision API]
    DECK --> VLM[VisionLlmProvider.completeWithImages]
    VLM --> RAW[presentation.analysis.json]
  end

  subgraph phase5 [Phase 5 - memory]
    MEM[hybridMemorySearch] --> VLM
  end

  subgraph phase6 [Phase 6 - notes]
    RAW --> NOTES[generate-notes + enrich]
    MAN --> NOTES
    TX --> NOTES
  end
```

---

## Phase 2 — Presentation segment detection

**Goal:** Know *when* a full deck was shown, not just isolated frames.

**Inputs:** `transcript.normalized.json`, `timeline.json`, optional tile/screen-share metadata.

**Heuristics (union, then merge gaps):**

- Cluster `visual_phrase` transcript cues and long monologues
- Single-speaker dominance + sparse audience signals during window
- Optional: gallery layout → one large non-face tile (reuse `detect-video-tiles` / content crop path)

**Output:** `analysis/presentation.segments.json`

```json
{
  "segments": [
    {
      "id": "pres_1",
      "startMs": 120000,
      "endMs": 480000,
      "detection": "transcript_cues",
      "confidence": 0.85,
      "frameIds": ["f_02_00_000", "..."]
    }
  ]
}
```

**Pipeline:** New stage `detecting_presentation` after `extracting_visual_frames`, before notes (or before vision if mode ≥ `deck`).

**Config:** `presentation.detection.enabled`, `minDurationMs`, `mergeGapMs`.

---

## Phase 3 — Deck construction (entire presentation as slides)

**Goal:** One image per distinct slide inside each segment (not 20 arbitrary timestamps).

**Steps:**

1. List frames whose `startMs` falls in segment `[startMs, endMs]`
2. Sort by time; **dedupe** with perceptual hash (Hamming distance &lt; threshold → same slide)
3. If `preferContentCrop`: re-extract from content tile at each slide’s timestamp
4. Cap at `presentation.deck.maxSlides` / `limits.maxSlidesPerMeeting`

**Output:**

- `analysis/presentation.deck.json` — ordered slides with `frameId`, paths, optional `phash`
- Timeline events: `type: "presentation_slide"` (extends `visual_frame` or sibling type)

**Artifacts per slide:** existing `frames/*.jpg` or `frames/deck_{segmentId}_{index}.jpg`

---

## Phase 4 — Multimodal vision provider

**Goal:** Send the **whole deck** (batched) to a vision-capable model for chart/slide understanding.

### API shape (new)

Extend `extension-registry.ts`:

```ts
export type VisionImageInput = {
  path: string
  mimeType?: "image/jpeg"
  label?: string // "Slide 3 @ 04:12"
}

export type VisionCompletionInput = {
  prompt: string
  system?: string
  images: VisionImageInput[]
  temperature?: number
  maxTokens?: number
  responseFormat?: "text" | "json"
}

export type VisionLlmProvider = {
  completeWithImages(input: VisionCompletionInput): Promise<LlmCompletionResult>
}
```

Register `openrouter-vision` (and optional `google` direct) alongside text `LlmProvider`.

### OpenRouter / Gemini

- Use **OpenRouter** with a multimodal model id from config (`presentation.vision.model`)
- Message content: array of `{ type: "text" }` + `{ type: "image_url", image_url: { url: "data:image/jpeg;base64,..." } }`
- Default model: `google/gemini-2.5-flash-preview` (override when `gemini-3-flash-preview` is available on your router)
- **Batching:** At most `limits.maxImagesPerRequest` images per call; multiple calls per deck if needed (`limits.maxDeckRequests`)

### Prompt contract (JSON out)

Ask the model to return structured JSON matching `PresentationAnalysis` in `src/domain/presentation.ts`:

- `deckSummary` — executive summary of the deck
- `slides[]` — per slide: title, summary, `chartDescriptions`, `keyMetrics`, OCR `rawText` when visible

Store raw + parsed: `analysis/presentation.analysis.json`.

### Local-first / privacy

- Images read from disk only; base64 in memory for the request
- Optional env `GRANARY_PRESENTATION_VISION=0` hard kill
- `doctor` check: API key + model supports vision

---

## Phase 5 — Memory-augmented deck analysis

**Goal:** When `presentation.mode === "deck_with_memory"`, let the vision model see **relevant past meetings**.

**Flow:**

1. Build query from `presentation.memory.queryFrom`:
   - `meeting_title` — current title
   - `deck_summary` — quick text pass from transcript excerpt (no vision)
   - `transcript_excerpt` — first N presentation sentences
2. `hybridMemorySearch(memoryStore, { query, limit: maxSnippets })`
3. Append to vision system prompt:

   ```
   Relevant past meetings (do not treat as ground truth for this deck):
   - [Q3 Planning / decision] ...
   ```

4. Persist `memoryContextUsed` on `PresentationAnalysis` for auditability

**Config:** `presentation.memory.enabled`, `maxSnippets`, `queryFrom`.

Text notes already use memory in `generate-notes`; this is **additional** context targeted at slide/chart continuity (e.g. “same chart as last week”).

---

## Phase 6 — Notes, timeline, export, TUI

**Notes prompt (`generate-notes.ts`):**

- If `presentation.analysis.json` exists, add section **Presentation & slides** with deck summary + per-slide bullets
- Prefer vision-derived chart text over guessing from transcript
- Keep Phase 1 embeds: `![](frames/...)` for key slides cited in Decisions

**Structured notes:**

- New section kind or attachments linking `slideIndex` + `frameId`
- `notes.structured.json` references `presentation.analysis.json`

**Timeline:**

- `presentation_segment` events spanning `[startMs, endMs]`
- `presentation_slide` events per deduped slide

**Export / TUI:**

- Obsidian: embed deck images under `analysis/frames/`
- TUI: thumbnail strip when browsing a `presentation_segment`

**Memory index:**

- New `MemoryDocument` kind: `presentation_slide` (caption + metrics text for search)

---

## Phase 7 — Frame curation (shipped)

Optional vision pass refines **when** to screenshot before final JPEG extraction.

| Step | Artifact |
|------|----------|
| Coarse preview strip (local ffmpeg) | `analysis/frames/preview/*.jpg`, `frames.preview.manifest.json` |
| Vision curator (batched) | `frames.curation.json` |
| Merge with heuristics + extract | `frames.manifest.json` (triggers include `curator`) |

Config (`presentation.curator`):

```json
{
  "presentation": {
    "mode": "frames_only",
    "curator": {
      "enabled": true,
      "previewIntervalMs": 45000,
      "maxPreviewFrames": 120,
      "maxImagesPerRequest": 24
    },
    "vision": { "provider": "openrouter" }
  }
}
```

Eval: `bun scripts/eval-frame-curation.ts <meeting-path> <gold.json>`.

---

## Pipeline stage order (final)

| Stage | When |
|-------|------|
| `extracting_preview_frames` | `curator.enabled` + video |
| `curating_visual_frames` | `curator.enabled` + vision provider |
| `extracting_visual_frames` | video + mode ≠ `off` |
| `detecting_presentation` | mode ≥ `deck` |
| `building_presentation_deck` | mode ≥ `deck` |
| `analyzing_presentation_vision` | mode ≥ `deck` + API key |
| `synthesizing_timeline` | (merge presentation events) |
| `generating_notes` | uses analysis + frames + transcript |

Resume flags: `granary process <id> --from presentation` (to add when stages land).

---

## Implementation checklist (one branch)

Atomic commits suggested:

1. Config + domain types (`presentation-config`, `presentation.ts`) — **this PR prep**
2. `VisionLlmProvider` + OpenRouter multimodal adapter
3. `detect-presentation-segments.ts` + tests
4. `build-presentation-deck.ts` (phash dedupe) + tests
5. `analyze-presentation-vision.ts` + demo provider
6. Wire `process-meeting.ts` stages + dry-run plan
7. Notes/export/timeline integration
8. `doctor` + `granary config` keys documentation
9. Optional: content-crop re-extract for slides

**Risks:** API cost (mitigate with limits), model deprecation (configurable model id), hallucinated chart numbers (prompt: “only state metrics visible in images”).

---

## Demo / CI

- `demo` vision provider returns fixture `presentation.analysis.json` from frame count
- No network in unit tests; integration test with mocked `fetch`
