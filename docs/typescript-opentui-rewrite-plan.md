# Granary TypeScript/OpenTUI Rewrite Plan

> Status: planning document  
> Direction: TypeScript-only terminal app using OpenTUI  
> Primary constraint: Interhuman works best with videos containing a single visible/active speaker

## 1. Product Direction

Rewrite Granary as a terminal-first meeting intelligence app.

The app imports a meeting recording, separates the meeting into speaker-aware timeline segments, sends single-speaker video clips to Interhuman, synthesizes the social signals with the diarized transcript, generates meeting notes, and lets the user chat with the meeting from a TUI.

The product should feel like a terminal-native version of a Granola-style meeting assistant, but with social context added from video.

## 2. Core Thesis

The app is not primarily a recorder. It is a meeting analysis pipeline with a terminal interface.

The canonical object is a meeting timeline. Every subsystem writes timestamped facts into that timeline:

- Transcript segments.
- Speaker turns.
- Interhuman social signals.
- Engagement samples.
- Conversation quality scores.
- Notes.
- Chat citations.

The TUI reads from the timeline and presents it interactively.

## 3. MVP Scope

The MVP should support recorded meetings only.

MVP user flow:

```bash
granary import ./meeting.mp4
granary process <meeting-id>
granary open <meeting-id>
```

Inside the TUI, the user can:

- Browse imported meetings.
- View diarized transcript.
- View speaker-turn social annotations.
- View generated notes, decisions, action items, and risks.
- Chat with the meeting and receive timestamp-cited answers.
- Rename speakers.

MVP must not include:

- Live recording.
- Real-time transcription.
- Real-time social signal display.
- Native macOS capture.
- Swift helper processes.
- Local diarization models.
- Per-face identity tracking.
- Terminal video playback.

## 4. Technology Choices

Runtime:

- Bun.
- TypeScript.
- OpenTUI.

Extensibility style:

- Mimic the Pi agent harness at a smaller scale: extensions are plain TypeScript modules that default-export a registration function.
- The host passes a narrow `GranaryExtensionAPI` object to each extension.
- Extensions register providers, commands, panels, hooks, and settings through that API.
- Core remains small and stable; optional integrations live outside the core pipeline.
- Built-in integrations use the same extension API as third-party integrations.

External tools:

- `ffmpeg` for media extraction, compression, segmentation, and clip generation.
- `ffprobe` for media metadata.

Managed APIs:

- Interhuman for video/social signal analysis.
- A managed transcription/diarization provider for MVP, such as AssemblyAI, Deepgram, ElevenLabs Scribe, or another API with speaker labels and word timestamps.
- OpenRouter, Anthropic, OpenAI, or Ollama-compatible API for notes and chat.

Storage:

- JSON files for MVP.
- Optional SQLite later when search, filtering, and large meeting libraries need it.

Package structure:

```text
src/
  cli/
    index.ts
    commands/
      import.ts
      process.ts
      open.ts
      doctor.ts
  tui/
    app.ts
    screens/
      meetings-screen.ts
      meeting-overview-screen.ts
      transcript-screen.ts
      social-screen.ts
      notes-screen.ts
      chat-screen.ts
      settings-screen.ts
    components/
      pane.ts
      transcript-row.ts
      timeline-bar.ts
      signal-badge.ts
      chat-pane.ts
  pipeline/
    process-meeting.ts
    ingest-media.ts
    transcribe-meeting.ts
    segment-speaker-video.ts
    analyze-social-signals.ts
    synthesize-timeline.ts
    generate-notes.ts
  extension-api/
    granary-extension-api.ts
    extension-registry.ts
    load-extensions.ts
  extensions/
    interhuman/
      index.ts
    assemblyai/
      index.ts
    openrouter/
      index.ts
  providers/
    transcription/
      transcription-provider.ts
    social-analysis/
      social-analysis-provider.ts
    llm/
      llm-provider.ts
  storage/
    meeting-store.ts
    file-store.ts
  domain/
    meeting.ts
    transcript.ts
    social-signal.ts
    timeline.ts
    notes.ts
    chat.ts
  utils/
    ffmpeg.ts
    time.ts
    ids.ts
    logger.ts
```

## 5. Extension Harness

The app should be extensible without becoming a plugin framework project.

Use a minimal harness inspired by Pi extensions:

```ts
export default async function extension(granary: GranaryExtensionAPI) {
  granary.registerTranscriptionProvider("assemblyai", provider)
  granary.registerSocialAnalysisProvider("interhuman", provider)
  granary.registerLlmProvider("openrouter", provider)
  granary.registerCommand("doctor", command)
  granary.registerPanel("social", panel)
  granary.registerHook("afterTimelineSynthesis", hook)
}
```

The core API should stay intentionally small:

```ts
type GranaryExtensionAPI = {
  registerTranscriptionProvider(id: string, provider: TranscriptionProvider): void
  registerSocialAnalysisProvider(id: string, provider: SocialAnalysisProvider): void
  registerLlmProvider(id: string, provider: LlmProvider): void
  registerCommand(id: string, command: GranaryCommand): void
  registerPanel(id: string, panel: GranaryPanel): void
  registerHook<EventName extends GranaryHookName>(name: EventName, hook: GranaryHook<EventName>): void
}
```

Core extension rules:

- Registration is synchronous from the host's perspective, though extension setup may be async.
- IDs must be unique per registry category.
- Duplicate IDs fail fast during startup.
- Extensions receive capabilities, not global mutable app internals.
- Provider interfaces are plain TypeScript objects with explicit methods.
- Built-in providers are loaded through the same registry path as external providers.

Initial built-in extensions:

- `extensions/interhuman` registers the Interhuman social-analysis provider.
- `extensions/assemblyai` registers the MVP transcription/diarization provider if selected.
- `extensions/openrouter` registers the MVP LLM provider if selected.

External extension loading can come later. The MVP only needs the registry and built-in extension loading, but the shape should not block external modules.

## 6. Meeting Storage Layout

Default local storage:

```text
~/.granary/meetings/<meeting-id>/
  meeting.json
  media/
    original.mp4
    audio.wav
    interhuman-source.mp4
  clips/
    speaker-turns/
      speaker_a_000012_000021.mp4
      speaker_b_000022_000041.mp4
  analysis/
    transcript.raw.json
    transcript.normalized.json
    diarization.json
    interhuman.raw.jsonl
    social.normalized.json
    timeline.json
    notes.json
    notes.md
    processing-log.jsonl
  chat.jsonl
```

`meeting.json` should be the index file:

```ts
type MeetingIndex = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  status: "imported" | "processing" | "processed" | "failed"
  sourceMediaPath: string
  localPath: string
  durationMs?: number
  speakers: Speaker[]
  artifacts: MeetingArtifacts
  errors?: ProcessingError[]
}
```

## 7. Canonical Data Model

Speaker:

```ts
type Speaker = {
  id: string
  label: string
  source: "diarization" | "user"
  confidence?: number
}
```

Transcript segment:

```ts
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

Diarization segment:

```ts
type DiarizationSegment = {
  id: string
  speakerId: string
  startMs: number
  endMs: number
  confidence?: number
}
```

Speaker video clip:

```ts
type SpeakerVideoClip = {
  id: string
  speakerId: string
  sourceStartMs: number
  sourceEndMs: number
  clipPath: string
  durationMs: number
  reason: "speaker_turn" | "merged_speaker_turns"
  containsSingleExpectedSpeaker: boolean
  qualityWarnings: ClipQualityWarning[]
}
```

Normalized social signal:

```ts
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
}
```

Signal attribution:

```ts
type SignalAttribution = {
  type: "single_speaker_clip" | "active_speaker_overlap" | "global" | "unknown"
  speakerId?: string
  confidence: number
  caveat?: string
}
```

Timeline event:

```ts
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

## 8. Processing Pipeline

### 7.1 Import

Input:

- `.mp4`
- `.mov`
- `.m4a`
- `.mp3`
- `.wav`

Steps:

```text
source file
→ create meeting id
→ create meeting directory
→ copy original media
→ run ffprobe
→ write meeting.json
```

Success criteria:

- Meeting appears in `granary open`.
- Duration and media metadata are available.

### 7.2 Audio Extraction

Steps:

```text
original media
→ ffmpeg
→ normalized mono/stereo wav
```

Recommended output:

```bash
ffmpeg -i original.mp4 -vn -acodec pcm_s16le -ar 16000 -ac 1 audio.wav
```

Success criteria:

- `audio.wav` exists.
- Transcription provider accepts it.

### 7.3 Transcription and Diarization

MVP should use a managed provider with speaker labels and word timestamps.

Required provider output:

- Speaker-labeled transcript.
- Segment-level timestamps.
- Word-level timestamps if available.
- Speaker count if available.
- Confidence if available.

Normalize provider output into:

- `transcript.normalized.json`.
- `diarization.json`.
- `speakers` in `meeting.json`.

Success criteria:

- Transcript renders with speaker labels.
- Speaker turns can be used for video segmentation.

### 7.4 Speaker-Turn Video Segmentation for Interhuman

Interhuman works best with videos containing a single speaker. Therefore, the app should not send the full meeting video as the primary analysis unit in MVP.

Instead:

```text
diarized speaker turns
→ clean/smooth speaker segments
→ generate speaker-turn clips
→ send each clip to Interhuman
→ remap clip-relative timestamps back to meeting timestamps
```

Segmentation rules:

- Use diarization/transcript speaker turns as the source of truth.
- Merge adjacent turns from the same speaker if the gap is below 750ms.
- Add small padding around each clip, default 500ms before and after.
- Clamp padding to avoid overlapping heavily with another speaker's turn.
- Skip clips shorter than 3 seconds unless provider/API proves short clips are useful.
- Split or compress clips that exceed Interhuman size limits.
- Mark clips as low quality if multiple speakers overlap, if the segment is mostly silence, or if the original video is likely a gallery/screen-share view.

Example `ffmpeg` clip command:

```bash
ffmpeg -ss 12.000 -to 21.500 -i original.mp4 \
  -vf "scale='min(1280,iw)':-2" \
  -c:v libx264 -preset veryfast -crf 28 \
  -c:a aac -b:a 96k \
  clips/speaker-turns/speaker_a_000012_000021.mp4
```

Important limitation:

- Audio diarization tells us who is speaking, not who is visible.
- If the video is gallery view, screen share, or does not show the active speaker, Interhuman may analyze the wrong visual subject or the group as a whole.
- MVP attribution should therefore say “during Speaker A's clip/turn” rather than claiming perfect emotional ownership.

Success criteria:

- Each clip maps to one expected speaker.
- Each Interhuman result can be mapped back to absolute meeting time.

### 7.5 Interhuman Analysis

For each speaker clip:

```text
speaker clip
→ Interhuman upload/analyze
→ raw response JSONL entry
→ normalized social signals
```

The Interhuman client should handle:

- API key loading from settings/environment.
- File size validation.
- MIME type detection.
- Retries for transient errors.
- Partial failure.
- Rate limiting/concurrency control.
- Caching by clip hash to avoid repeated uploads.

Concurrency should be conservative in MVP:

- Default max parallel uploads: 2.
- Configurable later.

Raw Interhuman output should be preserved:

```text
analysis/interhuman.raw.jsonl
```

Normalized output:

```text
analysis/social.normalized.json
```

Timestamp remapping:

```text
clip-relative signal start/end
+ clip sourceStartMs
= meeting absolute signal start/end
```

Success criteria:

- Social signals appear on the meeting timeline.
- If some clips fail, the meeting still processes with partial results.

### 7.6 Timeline Synthesis

Synthesis creates the app's primary analysis object.

Inputs:

- Transcript segments.
- Diarization segments.
- Speaker clips.
- Normalized Interhuman social signals.
- Engagement samples.
- Conversation quality results.

Rules:

- Prefer `single_speaker_clip` attribution for Interhuman signals produced from speaker-turn clips.
- Attach signal badges to transcript rows when signal and transcript overlap.
- If a signal overlaps several transcript rows, attach it to the row with the highest overlap.
- Do not attach social signals to unrelated speakers.
- Preserve unknown/global signals rather than forcing attribution.

Output:

```text
analysis/timeline.json
```

Success criteria:

- Transcript lines can show signal badges.
- Chat can cite both spoken content and social context.

### 7.7 Notes Generation

Generate notes after timeline synthesis.

Notes should include:

- Concise summary.
- Decisions.
- Action items with likely owners.
- Risks and blockers.
- Open questions.
- Social dynamics summary.
- Moments of hesitation, confusion, agreement, disengagement, or high engagement.

Prompting rule:

- Keep factual meeting notes separate from social interpretation.
- Use cautious language for social signals.

Preferred language:

- “Hesitation was detected during Bob's turn around 12:10.”
- “Engagement appeared lower during the budget discussion.”

Avoid:

- “Bob was lying.”
- “Alice was angry.”
- “The team rejected the proposal emotionally.”

Success criteria:

- Notes render in TUI.
- Notes cite timestamps for important claims.

### 7.8 Chat

MVP chat can use structured context assembly instead of a vector database.

For each user question:

```text
question
→ keyword/time/speaker matching over transcript and timeline
→ select relevant excerpts
→ include relevant social signals
→ LLM answer with citations
→ append to chat.jsonl
```

Later upgrades:

- SQLite FTS.
- Embeddings.
- Hybrid retrieval.
- Per-meeting semantic index.

Success criteria:

- User can ask what happened, who committed to what, where disagreement appeared, and where engagement changed.
- Answers cite timestamps.

## 9. TUI Design

Primary screens:

- Meetings.
- Meeting overview.
- Transcript.
- Social signals.
- Notes.
- Chat.
- Settings.

Global shortcuts:

```text
j/k       move selection
enter     open/select
tab       next pane
shift-tab previous pane
/         search
m         meetings
v         overview
t         transcript
s         social
n         notes
c         chat
p         process selected meeting
r         rename speaker
q         back/quit
?         help
```

Meeting list:

```text
┌ Granary ─ Meetings ─────────────────────────────┐
│ > Q3 Planning               processed   48m      │
│   Design Review             processing  01:12    │
│   Hiring Sync               failed      32m      │
└──────────────────────────────────────────────────┘
```

Transcript screen:

```text
┌ Transcript ─ Q3 Planning ─────────────────────────────────────┐
│ 00:01 Alice  We need to decide the launch window.             │
│ 00:13 Bob    I'm not sure the timeline is realistic. [hesitate]│
│ 00:26 Cara   We can reduce scope and still launch. [agreement] │
└───────────────────────────────────────────────────────────────┘
```

Social screen:

```text
┌ Social Signals ───────────────────────────────────────────────┐
│ Conversation quality: 78                                      │
│ Engagement: ▂▃▄▆▅▃▂▃▄▅                                        │
│                                                               │
│ Top moments:                                                  │
│ 12:13 Bob turn    hesitation high                             │
│ 18:44 Alice turn  agreement medium                            │
│ 23:02 Global      disengagement medium                        │
└───────────────────────────────────────────────────────────────┘
```

Chat screen:

```text
┌ Chat ─────────────────────────────────────────────────────────┐
│ You: Where did the team seem uncertain?                       │
│                                                               │
│ Granary: The clearest uncertainty appeared during the launch   │
│ timeline discussion. Bob questioned whether the schedule was   │
│ realistic at 00:13–00:26. That turn also had high hesitation.  │
│                                                               │
│ >                                                             │
└───────────────────────────────────────────────────────────────┘
```

## 10. Configuration

Configuration file:

```text
~/.granary/config.json
```

Shape:

```ts
type GranaryConfig = {
  storagePath: string
  transcription: {
    provider: "assemblyai" | "deepgram" | "elevenlabs"
    apiKeyEnv: string
  }
  interhuman: {
    apiKeyEnv: string
    maxParallelUploads: number
    clipPaddingMs: number
    minClipDurationMs: number
    maxClipDurationMs: number
    targetVideoWidth: number
    ffmpegCrf: number
  }
  llm: {
    provider: "openrouter" | "openai" | "anthropic" | "ollama"
    model: string
    apiKeyEnv?: string
    baseUrl?: string
  }
}
```

Environment variables:

```bash
INTERHUMAN_API_KEY=...
ASSEMBLYAI_API_KEY=...
OPENROUTER_API_KEY=...
```

## 11. CLI Commands

```bash
granary import <media-path> [--title "Q3 Planning"]
granary process <meeting-id> [--from scratch|transcript|social|notes]
granary open [meeting-id]
granary list
granary doctor
granary config set <key> <value>
granary speaker rename <meeting-id> <speaker-id> <label>
```

`granary doctor` should verify:

- Bun version.
- `ffmpeg` installed.
- `ffprobe` installed.
- Interhuman API key present.
- Transcription API key present.
- LLM configuration present.
- Storage directory writable.

## 12. Error Handling Strategy

Processing should be resumable.

Every stage writes artifacts only after successful completion. The app should be able to resume from the last complete artifact.

Stage statuses:

```text
imported
extracting_audio
transcribing
segmenting_video
analyzing_social
synthesizing_timeline
generating_notes
processed
failed
```

Partial failure rules:

- If transcription fails, processing fails.
- If some Interhuman clips fail, continue and mark social analysis partial.
- If notes generation fails, meeting can still be opened with transcript/social data.
- If chat fails, preserve the user question and show retry option.

## 13. Testing Strategy

Unit tests:

- Time utilities.
- Provider normalization.
- Speaker-turn merging.
- Clip planning.
- Timestamp remapping.
- Timeline synthesis.
- Chat context selection.

Integration tests:

- Import fixture media.
- Extract audio with `ffmpeg`.
- Generate planned speaker clips from fixture diarization.
- Normalize fixture Interhuman response.
- Build timeline from fixture transcript/social data.

Manual tests:

- One-speaker video.
- Two-speaker meeting with clear turn-taking.
- Gallery-view meeting.
- Screen-share-heavy meeting.
- Long meeting over 60 minutes.
- Failed Interhuman upload.
- Missing API keys.

MVP verification command:

```bash
bun test
bun run typecheck
granary doctor
granary import fixtures/two-speaker-meeting.mp4
granary process <meeting-id>
granary open <meeting-id>
```

## 14. Phase Plan

### Phase 0: Planning and Branch Setup

Deliverables:

- This rewrite plan.
- Optional branch: `rewrite/opentui-meeting-intel`.
- Decision record confirming TypeScript-only architecture.

Exit criteria:

- MVP boundaries are accepted.

### Phase 1: Project Scaffold

Deliverables:

- Bun TypeScript project.
- CLI entrypoint.
- OpenTUI app shell.
- Minimal extension registry.
- Built-in extension loading path.
- Basic file storage.
- Mock meeting data.

Exit criteria:

- `granary open` launches a TUI with mock meetings.
- A built-in extension can register a provider through `GranaryExtensionAPI`.

### Phase 2: Import and Storage

Deliverables:

- `granary import`.
- Meeting directory creation.
- `ffprobe` metadata.
- Meeting list screen.

Exit criteria:

- Imported meetings appear in the TUI.

### Phase 3: Audio Extraction and Transcription

Deliverables:

- `ffmpeg` audio extraction.
- Transcription provider interface.
- First managed transcription provider.
- Transcript screen.
- Speaker rename flow.

Exit criteria:

- User can see a diarized transcript for an imported meeting.

### Phase 4: Speaker Clip Planning and Generation

Deliverables:

- Speaker-turn merge/smoothing logic.
- Clip planning.
- `ffmpeg` clip generation.
- Clip quality warnings.

Exit criteria:

- Meeting produces single-speaker candidate clips for Interhuman.

### Phase 5: Interhuman Integration

Deliverables:

- Interhuman client.
- Clip upload/analyze.
- Raw response persistence.
- Normalized social signal model.
- Social screen.

Exit criteria:

- User can view social signals from single-speaker clips.

### Phase 6: Timeline Synthesis

Deliverables:

- Unified timeline.
- Transcript social badges.
- Engagement summary.
- Conversation quality summary.

Exit criteria:

- Transcript and social views are linked by timestamp and speaker.

### Phase 7: Notes and Chat

Deliverables:

- LLM provider interface.
- Notes generation.
- Chat context selection.
- Timestamp-cited answers.

Exit criteria:

- User can chat with the processed meeting.

### Phase 8: Hardening

Deliverables:

- Resume processing.
- Better progress display.
- API retry/caching.
- Long-meeting handling.
- Test coverage.

Exit criteria:

- The app can process realistic meetings without manual cleanup.

## 15. Main Risks

Single-speaker assumption:

- Interhuman works best on one speaker, but meeting recordings often show multiple people or screen shares.
- Mitigation: use diarization to cut speaker-turn clips, show attribution caveats, and prefer recordings where the active speaker is visible.

Active speaker visibility:

- The active audio speaker may not be the visible person in the video.
- Mitigation: mark clips with quality warnings and avoid overconfident emotional claims.

Diarization quality:

- Managed diarization may confuse speakers in large meetings.
- Mitigation: allow speaker rename, merge short turns, and preserve confidence scores.

Clip explosion:

- Long meetings can produce many speaker clips.
- Mitigation: merge adjacent turns, cap clip count in MVP if needed, cache clip hashes, and limit upload concurrency.

API cost and latency:

- Uploading many clips may be slow or expensive.
- Mitigation: process sequentially or with low concurrency, show progress, allow partial results.

Terminal UX limits:

- TUI is good for text and timelines, not video review.
- Mitigation: provide timestamp references and optional `open original video at timestamp` command later.

Ethical/social interpretation:

- Social signals can be misread if presented as facts.
- Mitigation: use cautious language and keep rationale/caveats visible.

## 16. Recommended First Build Slice

The first build slice should prove the pipeline without real APIs:

```text
Bun project
→ minimal extension registry
→ built-in provider registration test
→ OpenTUI shell
→ meeting store
→ fixture transcript
→ fixture Interhuman response
→ timeline synthesis
→ transcript/social/chat mock screens
```

Then add real media import, real transcription, real clip generation, and real Interhuman uploads.

This avoids getting blocked on API and media-processing details before the TUI/data model are validated.

## 17. Definition of MVP Done

The rewrite MVP is done when:

- A user can import a recorded meeting video.
- The app extracts audio.
- The app gets a speaker-labeled transcript.
- The app generates single-speaker candidate clips.
- The app sends those clips to Interhuman.
- The app maps Interhuman results back to the meeting timeline.
- The app generates meeting notes.
- The user can browse transcript, social signals, notes, and chat in OpenTUI.
- Chat answers cite timestamps and distinguish facts from social interpretations.

## Current Implementation State for Fresh Autoresearch Agents

This repository is no longer just a plan. The TypeScript/Bun rewrite has a working, tested scaffold under `apps/tui/src` and the legacy Swift/OpenOats app is preserved under `legacy/`.

Implemented and verified behavior:

- TypeScript/Bun CLI entrypoint is a thin tested wrapper.
- `GRANARY_HOME` controls local storage root.
- `granary import <media-path> [title]` imports media into `meetings/<id>` and writes `meeting.json`.
- `granary open` renders the stored meeting dashboard from the file store.
- `granary open <meeting-id>` renders processed artifacts when available.
- `granary open <meeting-id>` falls back to a helpful status/process hint for imported or missing-artifact meetings.
- `granary process <meeting-id> --demo` works locally with no external APIs or live shell commands by default.
- `granary process <meeting-id>` has provider-selection seams for non-demo processing.
- File meeting store supports import, list, load-by-id, and processed artifact loading.
- Processing pipeline updates meeting status to `processing`, `processed`, or `failed`.
- Processing pipeline stores failure metadata (error message and failed stage) in `meeting.json` when processing throws.
- Processing pipeline writes detailed stage transitions to `analysis/processing-log.jsonl`.
- Processing pipeline builds and runs injected `ffmpeg` commands for audio extraction and speaker clip generation.
- Speaker clip planning supports merge gaps, padding, minimum duration, and zero-clamped starts.
- Social analysis now runs against generated speaker clips.
- Clip-relative social provider responses are remapped to meeting-relative timestamps and speaker attribution.
- Raw per-clip social responses are persisted to `analysis/interhuman.raw.jsonl` as JSONL.
- Transcript, social, timeline, and notes artifacts are written under `analysis/`.
- Prompt builders exist for cautious notes and timestamp-cited meeting chat.
- Chat messages are persisted to `chat.jsonl` with timestamps.
- File-backed transcription provider available for non-demo testing with pre-generated transcripts.
- Fetch-based LLM provider available with injected fetch and no committed keys.
- Meeting detail model supports all processing states (processed, failed, processing, imported) with error metadata display.
- Extension registry supports transcription, social analysis, LLM, and command providers with duplicate-id checks.
- Built-in demo extension registers demo transcription/social/LLM providers.
- Built-in Interhuman extension has a safe no-key stub and a factory for an injectable real Interhuman client.
- Built-in extension collection can include real Interhuman when API key/dependencies are supplied.
- Environment provider config seam resolves provider IDs and optional Interhuman API key.
- Default runtime loads built-in extensions and passes env-derived provider config into process commands.
- Shell command runner seam exists for non-demo process execution.
- OpenTUI-facing dashboard model and injected renderer adapter exist, but the app still renders plain text in CLI tests.

Important constraints for future agents:

- Do not delete `legacy/`.
- Do not add real API keys to the repo.
- Do not call the live Interhuman API unless the user explicitly provides a key and asks for live verification.
- Preserve `process --demo` as a no-external-API, no-shell-command local demo path by default.
- Use TDD: write a failing user-visible/module-contract test first, watch it fail, then implement the smallest fix.
- Keep `bun test apps/tui/src` passing.

Recommended remaining larger TDD chunks:

1. Build concrete OpenTUI rendering around the existing dashboard/detail models while keeping terminal-dependent code behind injected seams.
2. Add real transcription provider adapter/client for one managed provider (e.g., AssemblyAI, Deepgram).
3. Add real LLM provider adapter/client for notes generation and chat (e.g., OpenRouter, Anthropic).
4. Add real Interhuman client integration when API key and dependencies are provided.
5. Update CLI to support all new features (chat persistence, processing log viewing, etc.).
9. Update README with actual commands, demo workflow, provider env vars, and current limitations.
10. Final cleanup pass: align storage layout/docs with implementation, remove stale plan claims, and ensure all tests/checks pass.

Suggested fresh autoresearch setup:

- Primary metric: `failing_tests`, lower is better.
- Secondary metric: `tests_passed`.
- Command: `bun test apps/tui/src` or a wrapper script that emits `METRIC failing_tests=<n>` and `METRIC tests_passed=<n>`.
- Suggested max iterations for the remaining larger chunks: `10`.
