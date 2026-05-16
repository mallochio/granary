# Granary Storage Format

**Version:** 1.0
**Status:** Active

## Overview

Granary stores meeting data as JSON files in a directory structure rooted at `~/.granary/meetings/` (or custom `GRANARY_HOME`). Each meeting has its own directory containing a `meeting.json` index file and subdirectories for media, analysis artifacts, and chat history.

## Directory Structure

```
~/.granary/meetings/<meeting-id>/
  meeting.json                    # Meeting index and metadata
  media/
    original.mp4                  # Imported source media
    audio.wav                     # Extracted audio (16kHz mono)
  analysis/
    transcript.normalized.json    # Speaker-labeled transcript segments
    social.normalized.json        # Normalized social signals
    timeline.json                 # Unified timeline events
    notes.md                      # Generated meeting notes
    processing-log.jsonl          # Stage-by-stage processing log
    interhuman.raw.jsonl          # Raw Interhuman API responses
    clips/                        # Generated speaker video clips
      <clip-id>.mp4
  chat.jsonl                      # Chat message history
```

## meeting.json

The meeting index file contains metadata and status information.

```typescript
type MeetingIndex = {
  id: string                      // Unique meeting identifier
  title: string                   // Meeting title
  status: "imported" | "processing" | "processed" | "failed"
  sourceMediaPath: string         // Original media file path
  localPath: string               // Meeting directory path
  createdAt: string               // ISO 8601 timestamp
  updatedAt: string               // ISO 8601 timestamp
  speakers: Speaker[]             // Diarized speakers
  lastError?: {                   // Present only when status is "failed"
    message: string               // Error message
    stage: string                 // Processing stage where error occurred
  }
  durationMs?: number             // Meeting duration in milliseconds
}

type Speaker = {
  id: string                      // Speaker identifier (e.g., "speaker_a")
  label: string                   // Display label (e.g., "Alice")
  source: "diarization" | "user"  // How speaker was identified
  confidence?: number             // Confidence score (0-1)
}
```

## analysis/transcript.normalized.json

Normalized transcript with speaker-labeled segments.

```typescript
type TranscriptNormalized = {
  speakers: Speaker[]             // List of speakers
  segments: TranscriptSegment[]   # Transcript segments
}

type TranscriptSegment = {
  id: string                      // Segment identifier
  speakerId: string               // Speaker reference
  startMs: number                 // Start time in milliseconds
  endMs: number                   // End time in milliseconds
  text: string                    // Transcribed text
  words?: WordTimestamp[]         // Optional word-level timestamps
  confidence?: number             // Segment confidence score
}
```

## analysis/social.normalized.json

Normalized social signals from Interhuman analysis.

```typescript
type SocialNormalized = {
  signals: SocialSignal[]
}

type SocialSignal = {
  id: string                      // Signal identifier
  sourceClipId: string            // Source video clip
  signal: string                  // Signal type (e.g., "engagement", "hesitation")
  startMs: number                 // Meeting-relative start time
  endMs: number                   // Meeting-relative end time
  clipStartMs: number             // Clip-relative start time
  clipEndMs: number               // Clip-relative end time
  meetingStartMs: number          // Meeting-relative start time (duplicate for convenience)
  meetingEndMs: number            // Meeting-relative end time
  probability: "low" | "medium" | "high"
  rationale?: string              // Explanation of signal
  attribution: SignalAttribution
}

type SignalAttribution = {
  type: "single_speaker_clip" | "active_speaker_overlap" | "global" | "unknown"
  speakerId?: string              // Attributed speaker
  confidence: number              // Attribution confidence
  caveat?: string                 // Attribution caveat
}
```

## analysis/timeline.json

Unified timeline combining transcript, social signals, and note markers.

```typescript
type TimelineEvent =
  | {
      id: string
      type: "speech"
      startMs: number
      endMs: number
      transcriptSegmentId: string
      speakerId: string
    }
  | {
      id: string
      type: "social_signal"
      startMs: number
      endMs: number
      socialSignalId: string
      speakerId?: string
    }
  | {
      id: string
      type: "note_marker"
      startMs: number
      title: string
      text: string
    }
```

## analysis/notes.md

Generated meeting notes in Markdown format. Contains:
- Summary
- Decisions
- Action items
- Risks and blockers
- Open questions
- Social dynamics summary (cautious language)

## analysis/processing-log.jsonl

JSONL file with one entry per processing stage transition.

```typescript
type ProcessingLogEntry = {
  stage: string                   // Processing stage name
  status: "started" | "completed" | "failed"
  timestamp: string               // ISO 8601 timestamp
  // Additional details vary by stage:
  segmentCount?: number           // For transcribing stage
  clipCount?: number              // For segmenting_video stage
  signalCount?: number            // For analyzing_social stage
  eventCount?: number             // For synthesizing_timeline stage
  clipId?: string                 // For analyzing_social stage
  error?: string                  // For failed status
}
```

**Stages logged:**
- `processing` — Overall processing started/completed
- `extracting_audio` — Audio extraction from video
- `transcribing` — Speech-to-text with diarization
- `segmenting_video` — Speaker clip planning
- `analyzing_social` — Per-clip Interhuman analysis
- `synthesizing_timeline` — Timeline construction
- `generating_notes` — LLM notes generation

## analysis/interhuman.raw.jsonl

JSONL file with raw Interhuman API responses, one per clip.

```typescript
type InterhumanRawEntry = {
  clipId: string                  // Clip identifier
  clipPath: string                // Path to video clip
  response: {                     // Raw API response
    signals: Array<{
      signal: string
      startMs: number
      endMs: number
      probability: string
      rationale?: string
    }>
  }
}
```

## chat.jsonl

JSONL file with chat message history.

```typescript
type ChatMessage = {
  role: "user" | "assistant"
  content: string                 // Message text
  timestamp: string               // ISO 8601 timestamp
}
```

## Clips Directory

Video clips generated for Interhuman analysis.

```
analysis/clips/
  <clip-id>.mp4                   # Speaker-turn video clip
```

**Clip naming:** `{speaker_id}_{startMs}_{endMs}.mp4`

**Clip properties:**
- Single speaker per clip (from diarization)
- Merge adjacent turns from same speaker if gap < 750ms
- Add padding (default 500ms before/after)
- Clamp padding to avoid overlapping other speakers
- Skip clips shorter than 3 seconds
- Scale to max 1280px width
- Compress with libx264 (CRF 28) and AAC (96k)
