# Granary — Original Project Brief

> ⚠️ **This is the original planning document written before implementation.**
> For the current state, see:
> - **SPEC.md** — full technical specification with implementation status per phase
> - **HANDOFF.md** — what's built, how to test, and integration checklist
>
> Last updated: 2026-05-07
>
> **Latest status**: All components built with 86.7% non-view test coverage (122 tests). App renamed to Granary. Private repo: [mallochio/granary](https://github.com/mallochio/granary).

## 1. Mission Statement
**Granary** is a macOS meeting assistant (fork of [OpenOats](https://github.com/yazinsai/OpenOats)) that, in addition to real‑time transcription and knowledge search, captures video of the meeting, performs accurate multi‑speaker diarization, segments video by speaker turn, and sends each speaker's video clip to the **Interhuman API** for facial expression, emotion, and social signal analysis. The result is a multimodal meeting record that understands not only **what** was said but **how** it was communicated.

## 2. Project Origin & Constraints
- **Base repository**: `https://github.com/mallochio/granary` (private fork of [OpenOats](https://github.com/yazinsai/OpenOats))
- **Target platform**: macOS 15+ on Apple Silicon.
- **API access**: Unlimited plan for Interhuman (endpoint: `POST https://api.interhuman.ai/v1/upload/analyze`).
- **Development scope**: Extend OpenOats's codebase (Swift), adding video capture, improved diarization, video segmentation, and Interhuman integration. No server‑side component; everything runs locally except the API call.

## 3. User Experience Goal
The user starts a meeting recording. Granary captures system audio + a user‑chosen video source (webcam, a specific window, or the entire screen). After the meeting, the transcript appears with colour‑coded speaker labels, and **social signal annotations** are overlaid on the timeline. A separate "Emotion Dashboard" summarises engagement, sentiment peaks, and behavioural signals for each speaker.

## 4. High‑Level Architecture (in OpenOats terms)
OpenOats is structured around these key directories:
- `Audio/` → audio capture, buffer management
- `Intelligence/` → LLM summarisation, search
- `Meeting/` → meeting lifecycle, storage
- `Models/` → `Speaker`, `Transcription`, etc.
- `Storage/` → SwiftData persistence
- `Views/` → SwiftUI interface

**Granary adds**:
- **VideoCapture/** → screen/window/camera capture via `ScreenCaptureKit` or `AVFoundation`
- **Diarization/** → multi‑speaker diarization using FluidAudio's built‑in pipeline
- **SocialAnalysis/** → Interhuman API client, result parsing, caching
- **VideoEditor/** → clip trimming with `AVAssetExportSession`
- UI updates to `MeetingView` and a new `EmotionDashboard`

## 5. Core Technical Decisions

### 5.1 Multi‑Speaker Diarization (replacing binary You/Them)
- **FluidAudio** (the audio library already used by OpenOats) has included diarization since version 0.12.5.
- **Action**: Update `FluidAudio` dependency in `Package.swift` to the latest release.
- **Implementation**:
  - Replace the hard‑coded `Speaker.you` / `Speaker.them` logic with dynamic `Speaker` objects created from diarization results.
  - Write a `DiarizationService` class that subscribes to the audio stream and exposes a `speakerSegments: AsyncStream<SpeakerSegment>`.
  - A `SpeakerSegment` contains `speakerId: String`, `start: TimeInterval`, `end: TimeInterval`.

### 5.2 Video Capture
- Use **ScreenCaptureKit** (macOS 13+) for capturing a display or a specific window. If a webcam is desired, fall back to `AVCaptureSession`.
- Record video to a temporary file in MP4 format (using `AVAssetWriter` with H.264/H.265).
- Timestamp the video frames using the host clock so they align with the audio stream.

### 5.3 Speaker‑Based Video Segmentation
- After the meeting ends (or in near‑real‑time), wait for the diarization result.
- For each speaker segment, use `AVAssetExportSession` to trim the full video.

### 5.4 Interhuman API Integration
- **Client**: `InterhumanClient` (async/await wrapper around `URLSession`).
- **Request**: `multipart/form-data` with field `file` containing the video clip.
- **Response model**: parse the JSON into Swift structs.
- Store results in SwiftData, associated with the `Meeting` and `Speaker` objects.

### 5.5 UI Integration
- Extend `TranscriptView` to show coloured dots/icons next to transcript lines, indicating detected emotions.
- Add a **"Social Dashboard"** panel (sidebar or sheet) that shows:
  - Per‑speaker engagement timeline (slider + chart)
  - Top 5 detected signals
  - Conversation quality score

## 6. Implementation Plan (Step‑by‑Step)

### Phase 0: Project Setup & Research
- [x] Fork OpenOats → Granary
- [x] Update FluidAudio to latest, verify diarization API exists.
- [x] Read Interhuman API docs thoroughly; understand the exact JSON schema.

### Phase 1: Diarization Overhaul
- Create `DiarizationService.swift` inside `Diarization/`
- Refactor `MeetingManager` to consume the diarization stream
- Update transcription pipeline to associate each utterance with the correct dynamic speaker

### Phase 2: Video Capture Module
- Create `VideoCaptureService.swift` (`VideoCapture/`)
- Wire into Meeting life‑cycle: start/stop video capture alongside audio capture

### Phase 3: Video Segmentation & API Calls
- Create `VideoSegmentor.swift` (`VideoEditor/`)
- Create `InterhumanClient.swift` (`SocialAnalysis/`)
- Create `SocialAnalysisPipeline.swift`: orchestrate segmentation → upload → parse → store

### Phase 4: UI & Data Display
- Create `SocialSignalModel` (SwiftData entity)
- Create `SocialTranscriptionView` with signal overlay
- Build `SocialDashboard.swift` as a new view

### Phase 5: Polish & Documentation
- Add settings to enable "Social Intelligence" feature
- Write documentation

## 7. Files to Create / Modify (Key List)

### New Directories:
- `Sources/OpenOats/VideoCapture/`
- `Sources/OpenOats/Diarization/`
- `Sources/OpenOats/SocialAnalysis/`
- `Sources/OpenOats/VideoEditor/`

### New Swift Files:
- `DiarizationService.swift`
- `VideoCaptureService.swift`
- `InterhumanClient.swift`
- `SocialAnalysisPipeline.swift`
- `VideoSegmentor.swift`
- `SocialDashboard.swift`
- `SocialSignalModels.swift`

### Modify Existing:
- `Package.swift` (FluidAudio version)
- `Models/Utterance.swift` (add social signal relationship)
- `App/LiveSessionController.swift` (integrate video & diarization)
- `Views/TranscriptView.swift` (add signal overlay)
- `Settings/SettingsTypes.swift` (add social analysis settings)

## 8. Interhuman API Reference

### POST /v1/upload/analyze
- **Auth**: `Authorization: Bearer <api_key>`
- **Body**: `multipart/form-data` with `file` field (10KB–32MB, mp4/avi/mov/mkv/webm)
- **Optional**: `include[]` field for `conversation_quality_overall`, `conversation_quality_timeline`

### Response Schema:
```json
{
  "signals": [
    {
      "type": "agreement",
      "start": 0,
      "end": 10,
      "probability": "high",
      "rationale": "Subject nodded repeatedly while maintaining eye contact."
    }
  ],
  "engagement_state": [
    {
      "start": 0,
      "end": 5,
      "state": "engaged"
    }
  ],
  "conversation_quality": {
    "overall": {
      "quality_index": 72,
      "clarity": 67,
      "authority": 68,
      "energy": 80,
      "rapport": 75,
      "learning": 70
    },
    "timeline": [...]
  }
}
```

## 9. Success Criteria
- A meeting recorded in Granary produces a transcript with more than two speakers.
- Each utterance has an associated video clip that is uploaded to Interhuman.
- Social signals appear visually in the transcript and in a dedicated dashboard.
- The feature is stable enough to be used in real‑world meetings without crashes.
