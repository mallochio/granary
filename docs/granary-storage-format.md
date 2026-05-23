# Granary Storage Format

**Version:** 1.1  
**Status:** Active  
**Changelog:** v1.1 — timeline event types aligned with implementation; `chat.jsonl` at meeting root; `socialAnalysisPartial`; `config.json`; clip ID format documented.

## Overview

Granary stores meeting data as JSON files in a directory structure rooted at `GRANARY_HOME` (default `~/.granary/meetings/`). Cross-meeting search uses `~/.granary/memory.db` (SQLite FTS5). See [memory-and-privacy.md](./memory-and-privacy.md).

## Top-level layout

```
~/.granary/
  config.json                     # Optional persisted settings (keys in env for secrets)
  memory.db                       # SQLite FTS index
  meetings/<meeting-id>/
    meeting.json
    media/
    analysis/
    chat.jsonl
```

## Directory Structure

```
~/.granary/meetings/<meeting-id>/
  meeting.json                    # Meeting index and metadata
  media/
    original.mp4                  # Imported source media (extension matches import)
    audio.wav                     # Extracted audio (16 kHz mono PCM)
  analysis/
    transcript.normalized.json    # Speaker-labeled transcript segments
    social.normalized.json        # Normalized social signals
    timeline.json                 # Unified timeline events
    notes.md                      # Generated meeting notes
    processing-log.jsonl          # Stage-by-stage processing log
    interhuman.raw.jsonl          # Raw per-clip social API responses
    clips/                        # Generated speaker video clips
      <clip-id>.mp4
  chat.jsonl                      # Chat message history (meeting root)
```

**Note:** Diarization is represented inside `transcript.normalized.json` and `meeting.json` speakers — there is no separate `diarization.json` file in the current implementation.

## meeting.json

```typescript
type MeetingIndex = {
  id: string
  title: string
  status: "imported" | "processing" | "processed" | "failed"
  sourceMediaPath: string
  localPath: string
  createdAt: string               // ISO 8601
  updatedAt: string
  speakers: Speaker[]
  lastError?: {
    message: string
    stage: string
  }
  durationMs?: number
  socialAnalysisPartial?: boolean  // true when some Interhuman clips failed
}

type Speaker = {
  id: string                      // e.g. "speaker_a"
  label: string
  source: "diarization" | "user"
  confidence?: number
}
```

On successful re-process after failure, `lastError` is cleared.

## config.json

Optional file at `~/.granary/config.json`. Secrets (API keys) remain in environment variables.

```typescript
type GranaryConfig = {
  storagePath?: string
  transcription?: { provider?: string; model?: string }
  interhuman?: {
    maxParallelUploads?: number
    clipPaddingMs?: number
    minClipDurationMs?: number
    maxClipDurationMs?: number
  }
  llm?: { provider?: string; model?: string }
}
```

## analysis/transcript.normalized.json

```typescript
type SpeakerTranscript = {
  speakers: Speaker[]
  segments: TranscriptSegment[]
}

type TranscriptSegment = {
  id: string
  speakerId: string
  startMs: number
  endMs: number
  text: string
  words?: WordTimestamp[]
  confidence?: number
}
```

## analysis/social.normalized.json

```typescript
type SocialNormalized = {
  signals: SocialSignal[]
}

type SocialSignal = {
  id: string
  sourceClipId: string
  signal: string
  startMs: number
  endMs: number
  clipStartMs: number
  clipEndMs: number
  meetingStartMs: number
  meetingEndMs: number
  probability: "low" | "medium" | "high"
  rationale?: string
  attribution: SignalAttribution
  speakerId?: string
}

type SignalAttribution = {
  type: "single_speaker_clip" | "active_speaker_overlap" | "global" | "unknown"
  speakerId?: string
  confidence: number
  caveat?: string
}
```

## analysis/timeline.json

Unified timeline written by `synthesizeTimeline`. Event types match `apps/tui/src/domain/timeline.ts`.

```typescript
type MeetingTimeline = {
  meetingId: string
  events: MeetingTimelineEvent[]
}

type MeetingTimelineEvent =
  | {
      id: string
      type: "transcript"
      startMs: number
      endMs?: number
      speakerId?: string
      text: string
      linkedSignalIds?: string[]
    }
  | {
      id: string
      type: "social_signal"
      startMs: number
      endMs?: number
      speakerId?: string
      signal: string
      probability?: "low" | "medium" | "high"
      rationale?: string
      modality?: string
    }
  | {
      id: string
      type: "note"
      startMs: number
      section: "summary" | "decision" | "action_item" | "risk" | "open_question"
      text: string
      citationIds: string[]
    }
  | {
      id: string
      type: "chat_answer"
      createdAt: string
      query: string
      answer: string
      citations: Array<{
        eventId: string
        startMs?: number
        endMs?: number
        quote?: string
      }>
    }
```

Transcript rows may include `linkedSignalIds` when social signals overlap that segment in time and speaker.

## analysis/notes.md

Generated meeting notes in Markdown: summary, decisions, action items, risks, open questions, and a cautious social dynamics section.

## analysis/processing-log.jsonl

```typescript
type ProcessingLogEntry = {
  stage: string
  status: "started" | "completed" | "failed"
  timestamp: string
  segmentCount?: number
  clipCount?: number
  signalCount?: number
  eventCount?: number
  clipId?: string
  error?: string
  skipped?: boolean
  reason?: string
}
```

**Stages:** `processing`, `extracting_audio`, `transcribing`, `segmenting_video`, `analyzing_social`, `synthesizing_timeline`, `generating_notes`.

## analysis/interhuman.raw.jsonl

One JSON object per line per successfully analyzed clip:

```typescript
type InterhumanRawEntry = {
  clipId: string
  clipPath: string
  response: unknown              // Provider-specific; includes signals array when normalized
}
```

Failed clips do not append a line; see `socialAnalysisPartial` on `meeting.json`.

## chat.jsonl

At the **meeting root** (not under `analysis/`).

```typescript
type ChatMessage = {
  role: "user" | "assistant"
  content: string
  timestamp: string              // ISO 8601
}
```

## Clips Directory

```
analysis/clips/<clip-id>.mp4
```

**Clip ID format:** `{speakerId}_{startMs padded}_{endMs padded}` (e.g. `speaker_a_000000500_000004500`).

**Planning rules (defaults):**

- Merge adjacent same-speaker turns if gap &lt; 750 ms
- Padding 500 ms before/after, clamped to avoid overlapping other speakers
- Skip clips shorter than 3000 ms
- Split or cap at 120000 ms max duration
- Scale to max 1280 px width; H.264 CRF 28, AAC 96k (when ffmpeg runs)
