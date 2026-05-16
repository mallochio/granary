# Granary — Technical Specification

> **Status**: Living document. Updated as assumptions are validated or invalidated.
> **Last updated**: 2026-05-06
> **Implementation status**: Phase 1 complete. Phases 2–6 not started. See §12 for details.

---

## Table of Contents

1. [Scope & Goals](#1-scope--goals)
2. [Assumption Audit](#2-assumption-audit)
3. [Existing Architecture (OpenOats)](#3-existing-architecture-openoats)
4. [Diarization — What Already Exists](#4-diarrization--what-already-exists)
5. [Video Capture — Technical Design](#5-video-capture--technical-design)
6. [Interhuman API Integration](#6-interhuman-api-integration)
7. [Video Segmentation & Upload Pipeline](#7-video-segmentation--upload-pipeline)
8. [Data Model — What Actually Exists vs What We Need](#8-data-model--what-actually-exists-vs-what-we-need)
9. [UI Design](#9-ui-design)
10. [Settings & Configuration](#10-settings--configuration)
11. [Permissions & Entitlements](#11-permissions--entitlements)
12. [Phased Implementation Plan](#12-phased-implementation-plan)
13. [Risk Register](#13-risk-register)
14. [Open Questions](#14-open-questions)

---

## 1. Scope & Goals

**Primary goal**: Extend OpenOats (now Granary) to capture video alongside audio during meetings, perform multi-speaker diarization, segment video by speaker turn, upload each segment to the Interhuman API, and display social signal analysis in the transcript and a dedicated dashboard.

**Non-goals**:
- Server-side processing (everything local except the API call)
- Real-time social signal display during recording (post-meeting analysis only in Phase 1)
- Audio-only meetings should continue to work exactly as before (video is opt-in)

**Platform**: macOS 15+ Apple Silicon only.

---

## 2. Assumption Audit

> The GRANARY_BRIEF.md (from the handoff document) makes several claims that need verification against the actual codebase. This section corrects them.

### ❌ Assumption: "Use SwiftData for persistence"

**Reality**: OpenOats uses **JSONL files** for persistence, managed by `SessionRepository`. There is no SwiftData dependency anywhere in the codebase. Sessions are stored as:
- `session.json` — the `SessionSidecar` (index + optional notes)
- `transcript.jsonl` — one `SessionRecord` per line (utterances)
- `scratchpad.md` — user scratchpad text
- `images/` — attached images
- Audio files (`.caf`, `.m4a`)

**Correction**: All new data (social signals, video metadata, analysis results) must be stored in JSONL/JSON files within the session directory. We will add:
- `social_analysis.json` — per-speaker analysis results from Interhuman
- `video_metadata.json` — video source, file paths, timing anchors

### ❌ Assumption: "Update FluidAudio to latest"

**Reality**: The codebase already pins FluidAudio at **0.13.5** (exact pin in Package.swift). This version already includes:
- `LSEENDDiarizer` — full streaming + offline LS-EEND diarization
- `SortformerDiarizer` — alternative diarizer
- `OfflineDiarizerManager` — batch diarization with VBx/AHC clustering
- `DiarizerTimeline` — generic timeline for any diarizer
- `DiarizerSegment` — typed segments with speaker index, start/end times, confidence

The existing `DiarizationManager.swift` already wraps `LSEENDDiarizer` and maps results to OpenOats' `Speaker` enum via `.remote(Int)`.

**Correction**: No FluidAudio version change needed. The diarization infrastructure is already in place and functional.

### ❌ Assumption: "Replace binary You/Them with dynamic Speaker objects"

**Reality**: The `Speaker` enum already has three cases: `.you`, `.them`, `.remote(Int)`. The `DiarizationManager.dominantSpeaker()` already returns `.remote(n)` when multiple speakers are detected. The `Speaker+Presentation.swift` extension already has a 10-color palette for remote speakers.

**Correction**: Speaker diarization mapping already works. The main improvement needed is:
- Making diarization data available for video segmentation (timeline export)
- Persisting diarization segments alongside transcript data for post-meeting use

### ⚠️ Assumption: "AVAssetExportSession for video trimming"

**Reality**: `AVAssetExportSession` is correct for the use case. However, it works synchronously with the asset and requires the full video file to exist. This is fine for post-meeting processing but not for real-time splitting.

**Validation**: This approach is sound for our post-meeting pipeline.

### ⚠️ Assumption: "ScreenCaptureKit for video capture"

**Reality**: `ScreenCaptureKit` is available on macOS 12.3+. It can capture:
- Entire displays
- Individual windows
- Individual apps

It does **not** capture webcams. For webcam, we need `AVCaptureSession` with `AVCaptureDevice` (the existing `CameraActivityMonitor.swift` already monitors camera state).

**Correction**: We need two capture backends:
1. `ScreenCaptureKit` for display/window/app capture
2. `AVFoundation` for webcam capture

The user chooses which source in settings.

### ❌ Assumption: "Interhuman probability is a float"

**Reality**: The Interhuman API returns `probability` as a **string** (`"high"`, `"medium"`, `"low"`), not a numeric float. The spec document in GRANARY_BRIEF.md says `probability: Double` which is wrong.

**Correction**: Model `probability` as an enum: `enum SignalProbability: String { case high, medium, low }`.

### ⚠️ Assumption: "Video clips fit within 32MB limit"

**Reality**: The Interhuman API accepts files 10KB–32MB. A 5-minute speaker turn at even moderate quality (2 Mbps H.264) would be ~75MB. We need a chunking or re-encoding strategy.

**Mitigation**: Re-encode clips at a lower bitrate before upload, or split long segments into sub-clips and merge the results. The spec must address this.

### ⚠️ Assumption: "Video timestamps align with audio timestamps"

**Reality**: This is the hardest unsolved problem. Audio buffers arrive via `AVAudioEngine` with sample-accurate timestamps. ScreenCaptureKit uses `CMSampleBuffer` timestamps based on the presentation clock. These clocks can drift.

**Mitigation**: Use `CMClockGetHostTimeClock()` as the common reference. Record the host time at video start and audio start, and compute offsets during segmentation. The existing `AudioRecorder.timingAnchors()` pattern provides a model.

---

## 3. Existing Architecture (OpenOats)

### 3.1 Directory Layout (source files only)

```
Sources/OpenOats/
├── App/
│   ├── AppContainer.swift        — Dependency injection, service lifecycle
│   ├── AppCoordinator.swift      — Meeting state machine, session history
│   ├── LiveSessionController.swift — Live session side effects (1400+ lines)
│   └── ...
├── Audio/
│   ├── AudioRecorder.swift       — Writes mic+system audio to CAF temp files
│   ├── MicCapture.swift          — AVAudioEngine mic capture
│   └── SystemAudioCapture.swift  — ScreenCaptureKit audio capture
├── Transcription/
│   ├── DiarizationManager.swift  — LSEEND diarizer wrapper (ALREADY EXISTS)
│   ├── TranscriptionEngine.swift — Orchestrates ASR + diarization
│   ├── BatchAudioTranscriber.swift — Post-meeting batch transcription
│   └── ...
├── Domain/
│   ├── Utterance.swift           — Speaker enum + Utterance struct
│   ├── MeetingState.swift        — State machine (idle/recording/ending)
│   └── MeetingTypes.swift        — CalendarEvent, MeetingMetadata, etc.
├── Models/
│   ├── Models.swift              — Suggestion, SessionRecord, etc.
│   └── TranscriptStore.swift     — In-memory observable transcript
├── Storage/
│   └── SessionRepository.swift   — JSONL-based persistence
├── Settings/
│   ├── SettingsTypes.swift       — TranscriptionModel, DiarizationVariant, etc.
│   └── SettingsStorage.swift     — UserDefaults + Keychain
└── Views/
    ├── TranscriptView.swift      — Transcript display
    ├── Speaker+Presentation.swift — Speaker color palette
    └── ...
```

### 3.2 Meeting Lifecycle

```
User clicks Start
  → AppCoordinator.handle(.userStarted(metadata))
    → state = .recording(metadata)
    → LiveSessionController.startTranscription()
      → AudioRecorder.startSession()
      → TranscriptionEngine.start()
        → DiarizationManager.load() [loads LS-EEND model]
        → Streaming audio loop:
            AudioRecorder.writeMicBuffer() / writeSysBuffer()
            DiarizationManager.feedAudio()
            TranscriptionEngine processes → Utterances
            DiarizationManager.dominantSpeaker() → Speaker.remote(n)

User clicks Stop
  → AppCoordinator.handle(.userStopped)
    → state = .ending(metadata)
    → LiveSessionController.finalizeCurrentSession()
      → TranscriptionEngine.finalize()
      → DiarizationManager.finalize()
      → AudioRecorder.finalizeRecording()
      → SessionRepository.finalizeSession()
      → (optional) BatchAudioTranscriber.process()
    → state = .idle
```

### 3.3 Persistence Model

Each session lives in a directory under `~/Library/Application Support/OpenOats/sessions/<sessionID>/`:

```
<sessionID>/
├── session.json          — SessionSidecar (SessionIndex + GeneratedNotes)
├── transcript.jsonl      — [SessionRecord] (one JSON object per line)
├── scratchpad.md         — User scratchpad text
├── images/               — Attached images
├── mic.caf               — (optional) Raw mic audio
├── sys.caf               — (optional) Raw system audio
├── batch_mic.caf         — (optional) Audio for batch re-transcription
└── <timestamp>.m4a       — (optional) Final merged audio recording
```

`SessionIndex` fields: `id`, `startedAt`, `endedAt`, `title`, `utteranceCount`, `hasNotes`, `language`, `meetingApp`, `engine`, `tags`, `folderPath`, etc.

---

## 4. Diarization — What Already Exists

### 4.1 FluidAudio LS-EEND API (v0.13.5)

The `LSEENDDiarizer` class provides:

**Streaming mode** (what OpenOats uses):
```swift
let diarizer = LSEENDDiarizer()
try await diarizer.initialize(variant: .dihard3)  // Downloads model from HuggingFace
try diarizer.addAudio(samples, sourceSampleRate: 16000)
let update = try diarizer.process()  // Returns DiarizerTimelineUpdate?
diarizer.finalize()  // Flush remaining frames
```

**Offline mode** (useful for post-meeting re-analysis):
```swift
let timeline = try diarizer.processComplete(audioFileURL: url)
// timeline.speakers → [Int: DiarizerSpeaker]
// speaker.finalizedSegments → [DiarizerSegment]
// segment.startTime, segment.endTime, segment.speakerIndex
```

**Key types**:
- `DiarizerTimeline` — holds all predictions and segments
- `DiarizerSpeaker` — has `index`, `name?`, `finalizedSegments`, `tentativeSegments`
- `DiarizerSegment` — has `speakerIndex`, `startTime` (Float seconds), `endTime` (Float seconds), `confidence`
- `DiarizerTimelineUpdate` — delta from a streaming step

### 4.2 Existing DiarizationManager (OpenOats)

Located at `Transcription/DiarizationManager.swift`. It:
1. Wraps `LSEENDDiarizer` as an `actor`
2. Provides `feedAudio(_ samples: [Float])` — feeds audio at 16kHz
3. Provides `dominantSpeaker(from:to:)` → `Speaker` — maps diarizer index to `.remote(n)`
4. Provides `speakerRuns(from:to:)` → `[BatchTranscriptionSegmentLayout.SpeakerRun]` — for splitting transcription segments by speaker
5. Falls back to `.them` when only one speaker is detected

### 4.3 What We Need to Add (Diarization)

The existing diarization is sufficient for speaker labeling in the transcript. What we need for video segmentation:

1. **Export the full diarization timeline** as a list of `SpeakerSegment` structs (speakerId, startTime, endTime) after the meeting ends. This is just reading from `diarizer.timeline.speakers` after `finalize()`.

2. **Persist diarization segments** alongside the session data so the video segmentation pipeline can use them post-meeting.

3. **No new DiarizationService class needed** — the existing `DiarizationManager` already does everything. We just need to extract and persist the timeline data.

---

## 5. Video Capture — Technical Design

### 5.1 Capture Backends

#### 5.1.1 Screen/Window Capture (ScreenCaptureKit)

`SCStream` captures the screen or a window as a stream of `CMSampleBuffer` frames.

```swift
import ScreenCaptureKit

let config = SCStreamConfiguration()
config.width = 1920
config.height = 1080
config.minimumFrameInterval = CMTime(value: 1, timescale: 30)  // 30 fps
config.capturesAudio = false  // We handle audio separately

let filter = SCContentFilter(display: display, excludingApplications: [], exceptingWindows: [])
let stream = SCStream(filter: filter, configuration: config, delegate: delegate)
try stream.addStreamOutput(videoOutput, type: .video, sampleHandlerQueue: videoQueue)
try await stream.startCapture()
```

**Write to file**: Use `AVAssetWriter` with `AVAssetWriterInput` to write `CMSampleBuffer` frames to an MP4 file.

#### 5.1.2 Webcam Capture (AVFoundation)

```swift
import AVFoundation

let session = AVCaptureSession()
session.sessionPreset = .high
let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front)
let input = try AVCaptureDeviceInput(device: device)
session.addInput(input)
let output = AVCaptureVideoDataOutput()
output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
session.addOutput(output)
session.startRunning()
```

**Write to file**: Same `AVAssetWriter` approach.

### 5.2 VideoCaptureService Design

```swift
/// Abstracts over ScreenCaptureKit and AVFoundation for video capture.
actor VideoCaptureService {
    enum VideoSource: Sendable {
        case display(CGDirectDisplayID)
        case window(CGWindowID)
        case webcam(AVCaptureDevice)
    }
    
    enum State { case idle, preparing, recording, stopping }
    
    private var state: State = .idle
    private var assetWriter: AVAssetWriter?
    private var videoInput: AVAssetWriterInput?
    private var outputURL: URL?
    private var recordingStartDate: Date?
    
    /// Start recording from the given source to a temp file.
    func startRecording(source: VideoSource) async throws
    
    /// Stop recording and return the URL of the MP4 file.
    func stopRecording() async throws -> URL?
    
    /// The host-time timestamp when recording started (for alignment with audio).
    var startDate: Date? { recordingStartDate }
}
```

### 5.3 Clock Alignment Strategy

This is the most technically challenging aspect. We need to map video timestamps to audio timestamps.

**Approach**:
1. Record the host clock time (`CFAbsoluteTimeGetCurrent()`) at the moment video capture starts and the moment audio capture starts.
2. `CMSampleBuffer` from ScreenCaptureKit has `presentationTimeStamp` (PTS) based on the host clock.
3. Audio buffers from `AVAudioEngine` have `AVAudioTime` with host time and sample time.
4. During segmentation, compute the offset: `videoOffset = audioStartDate - videoStartDate`.
5. For a diarization segment at audio time `T`, the corresponding video time is `T - videoOffset`.

**Reference pattern**: The existing `AudioRecorder.timingAnchors()` already implements this pattern for mic/system audio alignment. We mirror it for video.

### 5.4 Output Format

- **Container**: MP4 (`.mp4`)
- **Video codec**: H.264 (hardware accelerated on Apple Silicon)
- **Resolution**: Match source (1920×1080 for display, native for webcam)
- **Frame rate**: 30 fps (configurable)
- **Audio**: No embedded audio (audio is captured separately by existing pipeline)

### 5.5 Temporary File Management

Video files can be large (100MB+ for a 30-minute meeting). Store in:
```
NSTemporaryDirectory()/granary_video_<timestamp>.mp4
```

On meeting finalization, either:
- Move to session directory if video is enabled
- Delete if user disabled video persistence

---

## 6. Interhuman API Integration

### 6.1 Endpoint

```
POST https://api.interhuman.ai/v1/upload/analyze
Authorization: Bearer <api_key>
Content-Type: multipart/form-data
```

**Form fields**:
| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `file` | file | Yes | 10KB–32MB. Formats: mp4, avi, mov, mkv, mpeg-ts, webm |
| `include[]` | string[] | No | `conversation_quality_overall`, `conversation_quality_timeline` |

**Optional header**: `X-Client-Request-Id` for request correlation.

### 6.2 Response Schema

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
    "timeline": [
      {
        "start": 0,
        "end": 10,
        "values": {
          "quality_index": 70,
          "clarity": 69,
          "authority": 70,
          "energy": 78,
          "rapport": 77,
          "learning": 68
        }
      }
    ]
  }
}
```

### 6.3 Swift Data Models

```swift
// MARK: - Interhuman API Models

struct InterhumanSignal: Codable, Sendable, Identifiable {
    let id = UUID()
    let type: String          // e.g., "agreement", "confidence", "confusion"
    let start: Double         // Seconds from clip start
    let end: Double           // Seconds from clip start
    let probability: SignalProbability
    let rationale: String
    
    enum CodingKeys: String, CodingKey { case type, start, end, probability, rationale }
}

enum SignalProbability: String, Codable, Sendable {
    case high, medium, low
}

struct EngagementState: Codable, Sendable {
    let start: Double
    let end: Double
    let state: EngagementLevel
}

enum EngagementLevel: String, Codable, Sendable {
    case engaged, disengaged, neutral
}

struct ConversationQuality: Codable, Sendable {
    let overall: QualityScores
    let timeline: [QualityTimelineEntry]?
}

struct QualityScores: Codable, Sendable {
    let qualityIndex: Int
    let clarity: Int
    let authority: Int
    let energy: Int
    let rapport: Int
    let learning: Int
    
    enum CodingKeys: String, CodingKey {
        case qualityIndex = "quality_index"
        case clarity, authority, energy, rapport, learning
    }
}

struct QualityTimelineEntry: Codable, Sendable {
    let start: Double
    let end: Double
    let values: QualityScores
}

struct InterhumanAnalysisResult: Codable, Sendable {
    let signals: [InterhumanSignal]
    let engagementState: [EngagementState]
    let conversationQuality: ConversationQuality?
    
    enum CodingKeys: String, CodingKey {
        case signals
        case engagementState = "engagement_state"
        case conversationQuality = "conversation_quality"
    }
}
```

### 6.4 InterhumanClient

```swift
actor InterhumanClient {
    private let apiKey: String
    private let session: URLSession
    private let baseURL = URL(string: "https://api.interhuman.ai/v1/upload/analyze")!
    
    init(apiKey: String, session: URLSession = .shared) {
        self.apiKey = apiKey
        self.session = session
    }
    
    /// Upload a video file and receive social signal analysis.
    /// - Throws: `InterhumanError` for API errors, or standard `URLError`s.
    func analyze(videoURL: URL, includeConversationQuality: Bool = true) async throws -> InterhumanAnalysisResult
    
    /// Check if a clip is within the 32MB limit.
    static func fileSizeMB(_ url: URL) -> Double
}

enum InterhumanError: Error, LocalizedError {
    case fileTooLarge(Double)           // Size in MB
    case fileTooSmall
    case invalidResponse(Int, String?)  // StatusCode, body
    case rateLimited(RetryAfterSeconds?)
    case apiKeyMissing
}
```

### 6.5 File Size Strategy

The Interhuman API limits uploads to 32MB. For long speaker turns:

1. **If clip ≤ 30MB**: Upload directly (leave 2MB headroom).
2. **If clip > 30MB**: Re-encode at lower bitrate using `AVAssetExportSession` with a custom preset:
   ```swift
   // Calculate target bitrate: (30 * 8 * 1024 * 1024) / durationSeconds
   // This ensures the output is under 30MB
   ```
3. **Minimum clip duration**: 3 seconds. Clips shorter than 3s are skipped (too short for meaningful analysis).

---

## 7. Video Segmentation & Upload Pipeline

### 7.1 Pipeline Overview

```
Meeting ends
  ↓
1. DiarizationManager.finalize() → full timeline
  ↓
2. Extract SpeakerSegment[] from timeline
   (speakerId, startTime, endTime for each continuous speaker turn)
  ↓
3. For each segment where duration ≥ 3s:
   a. Trim full video using AVAssetExportSession
   b. Re-encode if > 30MB
   c. Upload to Interhuman API
   d. Parse response → InterhumanAnalysisResult
  ↓
4. Persist all results to social_analysis.json
  ↓
5. Update UI (SocialDashboard)
```

### 7.2 VideoSegmentor

```swift
struct SpeakerVideoSegment: Sendable {
    let speakerId: String     // Maps to Speaker.storageKey
    let startTime: TimeInterval  // Seconds from meeting start
    let endTime: TimeInterval
    let clipURL: URL?         // Set after trimming
}

actor VideoSegmentor {
    /// Given the full video URL and diarization segments, trim the video
    /// into per-speaker clips.
    func segmentVideo(
        videoURL: URL,
        segments: [SpeakerVideoSegment],
        outputDirectory: URL
    ) async throws -> [SpeakerVideoSegment]
    
    /// Trim a single time range from a video file.
    private func trimVideo(
        sourceURL: URL,
        startTime: TimeInterval,
        endTime: TimeInterval,
        outputURL: URL
    ) async throws
}
```

### 7.3 SocialAnalysisPipeline

```swift
/// Note: Implemented as `final class` (not actor) with NSLock for thread-safe
/// cancellation, to resolve Swift 6 concurrency constraints.
final class SocialAnalysisPipeline: @unchecked Sendable {
    enum Status: Sendable {
        case idle
        case segmenting(progress: Double)
        case uploading(speakerId: String, clipIndex: Int, totalClips: Int)
        case processing(speakerId: String)
        case completed(SocialAnalysisSession)
        case failed(String)
    }
    
    private let interhumanClient: InterhumanClient
    private let segmentor: VideoSegmentor
    private var status: Status = .idle
    
    /// Run the full pipeline for a completed meeting.
    func analyze(
        videoURL: URL,
        speakerSegments: [SpeakerVideoSegment],
        sessionID: String,
        outputDirectory: URL
    ) async throws -> SocialAnalysisSession
    
    /// Cancel in-progress analysis.
    func cancel()
}
```

### 7.4 Timing & Scheduling

The pipeline runs **after meeting finalization**, as a background task:
- It does not block the UI
- Status is observable via `@Observable` for the UI to show progress
- If the app is quit during analysis, the pipeline should resume on next launch (persist partial results)

---

## 8. Data Model — What Actually Exists vs What We Need

### 8.1 Existing Models (No Changes Needed)

| Model | Location | Notes |
|-------|----------|-------|
| `Speaker` | `Domain/Utterance.swift` | `.you`, `.them`, `.remote(Int)` — already supports multi-speaker |
| `Utterance` | `Domain/Utterance.swift` | Has `speaker`, `text`, `timestamp` |
| `SessionRecord` | `Models/Models.swift` | JSONL-persisted utterance record |
| `SessionIndex` | `Storage/SessionRepository.swift` | Session metadata for history |
| `DiarizerSegment` | FluidAudio | `speakerIndex`, `startTime`, `endTime`, `confidence` |

### 8.2 New Models to Add

#### `Sources/OpenOats/SocialAnalysis/SocialAnalysisModels.swift`

```swift
/// A single speaker's analysis from the Interhuman API.
struct SpeakerSocialAnalysis: Codable, Sendable, Identifiable {
    let id: UUID
    let speakerKey: String      // Speaker.storageKey (e.g., "remote_1")
    let clipStartTime: TimeInterval
    let clipEndTime: TimeInterval
    let signals: [InterhumanSignal]
    let engagementStates: [EngagementState]
    let uploadedAt: Date
    let interhumanCorrelationId: String?  // From response header
}

/// Complete social analysis for a meeting session.
struct SocialAnalysisSession: Codable, Sendable {
    let sessionID: String
    let analyzedAt: Date
    let videoSource: VideoSourceDescriptor
    let speakerAnalyses: [SpeakerSocialAnalysis]
    let conversationQuality: ConversationQuality?
    let totalClipsUploaded: Int
    let failedClips: Int
    let status: AnalysisCompletionStatus
    
    /// Aggregate signals across all speakers, sorted by time.
    var allSignals: [AnnotatedSignal] { ... }
}

/// A signal annotated with the speaker who exhibited it.
struct AnnotatedSignal: Codable, Sendable, Identifiable {
    let id: UUID
    let speakerKey: String
    let type: String
    let startTime: TimeInterval  // Absolute meeting time
    let endTime: TimeInterval
    let probability: SignalProbability
    let rationale: String
}

enum AnalysisCompletionStatus: String, Codable, Sendable {
    case completed
    case partial       // Some clips failed
    case failed        // All clips failed
    case cancelled
}

struct VideoSourceDescriptor: Codable, Sendable {
    enum SourceType: String, Codable, Sendable {
        case display, window, webcam
    }
    let type: SourceType
    let displayName: String
    let resolution: String?   // e.g., "1920x1080"
    let durationSeconds: TimeInterval
    let fileSizeBytes: Int64
}
```

#### `Sources/OpenOats/SocialAnalysis/DiarizationExport.swift`

```swift
/// Exported diarization timeline for use by the video segmentation pipeline.
struct DiarizationExport: Codable, Sendable {
    let sessionID: String
    let exportedAt: Date
    let segments: [ExportedSpeakerSegment]
    let variant: String  // e.g., "dihard3"
}

struct ExportedSpeakerSegment: Codable, Sendable {
    let speakerIndex: Int
    let speakerKey: String     // "remote_1", etc.
    let startTime: TimeInterval
    let endTime: TimeInterval
    let confidence: Float
}
```

### 8.3 Session Directory (Extended Layout)

```
<sessionID>/
├── session.json
├── transcript.jsonl
├── scratchpad.md
├── images/
├── <timestamp>.m4a                (optional audio)
├── diarization_export.json        ← NEW: diarization timeline
├── video/
│   ├── full_recording.mp4         ← NEW: full video capture
│   ├── clip_remote_1_0000.mp4     ← NEW: trimmed speaker clips
│   ├── clip_remote_1_0001.mp4
│   ├── clip_remote_2_0000.mp4
│   └── ...
├── social_analysis.json           ← NEW: Interhuman results
└── social_analysis_status.json    ← NEW: pipeline progress
```

---

## 9. UI Design

### 9.1 Transcript Signal Overlay

Modify `TranscriptView` to show social signal indicators next to transcript lines.

**Design**:
- Each `UtteranceBubble` gains a row of small colored dots below the text
- Each dot represents a detected signal (e.g., 🟢 agreement, 🟡 confusion, 🔴 frustration)
- Dots are clickable to show a tooltip/popover with the signal rationale
- Signals are time-mapped: a signal at meeting time T is shown on the nearest utterance

**Implementation**:
- New `SocialTranscriptView` that wraps `TranscriptView` and overlays signals
- Signals are passed as a parameter, keyed by time range
- No changes to existing `UtteranceBubble` — new overlay view instead

### 9.2 Social Dashboard

A new sidebar panel or sheet accessible from the meeting detail view.

**Layout**:
```
┌─────────────────────────────────────────────┐
│ Social Dashboard                    [Close]  │
├─────────────────────────────────────────────┤
│                                              │
│ ┌─ Speaker 1 ──────────────────────────────┐ │
│ │ Engagement: ████████░░ 80% (engaged)     │ │
│ │ Top signals:                             │ │
│ │  • agreement (high, 3x)                  │ │
│ │  • confidence (high, 2x)                 │ │
│ │  • confusion (medium, 1x)                │ │
│ └──────────────────────────────────────────┘ │
│                                              │
│ ┌─ Speaker 2 ──────────────────────────────┐ │
│ │ Engagement: █████░░░░░ 50% (neutral)     │ │
│ │ Top signals:                             │ │
│ │  • frustration (high, 2x)                │ │
│ │  • skepticism (medium, 1x)               │ │
│ └──────────────────────────────────────────┘ │
│                                              │
│ ┌─ Conversation Quality ───────────────────┐ │
│ │ Quality Index: 72/100                    │ │
│ │ Energy: ████████░░ 80                    │ │
│ │ Rapport: ███████░░░ 75                   │ │
│ │ Clarity: ██████░░░░ 67                   │ │
│ │ Authority: ██████░░░░ 68                 │ │
│ │ Learning: ███████░░░ 70                  │ │
│ └──────────────────────────────────────────┘ │
│                                              │
│ ┌─ Engagement Timeline ────────────────────┐ │
│ │ Speaker 1: ████████░░░░░██████████████   │ │
│ │ Speaker 2: ░░░░░░░░████░░░░░░░░░░░░░░   │ │
│ │          0:00    5:00    10:00   15:00   │ │
│ └──────────────────────────────────────────┘ │
│                                              │
└─────────────────────────────────────────────┘
```

### 9.3 Video Source Picker

A new UI element in the recording controls area:
- Dropdown or popover to select video source
- Shows available displays, windows, and webcams
- Option to disable video capture entirely (audio-only mode)

---

## 10. Settings & Configuration

### 10.1 New Settings (add to `SettingsTypes.swift`)

```swift
/// Video capture source for Granary's social intelligence features.
enum VideoCaptureSource: String, CaseIterable, Identifiable, Codable {
    case disabled
    case primaryDisplay
    case specificWindow
    case webcam
    
    var id: String { rawValue }
    var displayName: String { ... }
}

/// Whether to include conversation quality analysis from Interhuman.
enum ConversationQualityMode: String, CaseIterable, Identifiable, Codable {
    case disabled
    case overallOnly
    case withTimeline
    
    var id: String { rawValue }
    var displayName: String { ... }
}
```

### 10.2 New Settings Keys

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `videoCaptureEnabled` | Bool | `false` | Master toggle for video capture |
| `videoCaptureSource` | VideoCaptureSource | `.disabled` | Which source to capture (enum in `VideoCaptureService.swift`) |
| `interhumanApiKey` | String (Keychain) | `""` | Interhuman API key |
| `socialAnalysisEnabled` | Bool | `false` | Enable Interhuman analysis |
| `includeConversationQualityTimeline` | Bool | `true` | Request detailed quality timeline data from Interhuman |
| `persistVideoRecordings` | Bool | `false` | Keep video files after analysis |
| `autoAnalyzeOnMeetingEnd` | Bool | `true` | Start pipeline automatically |

> **Note**: The original spec proposed a `ConversationQualityMode` enum with `disabled/overallOnly/withTimeline` cases. This was simplified to a single `includeConversationQualityTimeline` Bool during implementation. The `VideoCaptureSource` enum was placed in `VideoCaptureService.swift` rather than `SettingsTypes.swift`.

---

## 11. Permissions & Entitlements

### 11.1 Screen Recording Permission

ScreenCaptureKit requires screen recording permission (System Settings → Privacy & Security → Screen Recording). The app must:
1. Check `CGPreflightScreenCaptureAccess()` before attempting capture
2. If not granted, prompt the user via `CGRequestScreenCaptureAccess()`
3. Show a user-friendly explanation of why permission is needed

### 11.2 Camera Permission (for webcam)

If using `AVCaptureDevice` for webcam:
1. Check `AVCaptureDevice.authorizationStatus(for: .video)`
2. Request access via `AVCaptureDevice.requestAccess(for: .video)`

### 11.3 Entitlements

Add to `OpenOats.entitlements`:
```xml
<key>com.apple.security.app-sandbox</key>
<true/>
<key>com.apple.security.device.camera</key>
<true/>
```

Note: Screen recording permission does not require a sandbox entitlement — it's a TCC (Transparency, Consent, and Control) permission managed by the system.

---

## 12. Phased Implementation Plan

### Phase 1: Foundation (No Behavior Changes) — ✅ COMPLETE

**Goal**: Add data models and settings without changing any existing behavior.

1. ✅ Create `Sources/OpenOats/SocialAnalysis/SocialAnalysisModels.swift` — 15 types (InterhumanSignal, EngagementState, QualityScores, SocialAnalysisSession, AnnotatedSignal, VideoSourceDescriptor, etc.)
2. ✅ Create `Sources/OpenOats/SocialAnalysis/InterhumanClient.swift` — Full API client with multipart upload, file validation (10KB–32MB), exponential backoff retry, bearer auth
3. ✅ Create `Sources/OpenOats/SocialAnalysis/DiarizationExport.swift` — ExportedSpeakerSegment and DiarizationExport with query helpers
4. ✅ Add 7 new settings to `SettingsStore.swift` — videoCaptureEnabled, videoCaptureSource, socialAnalysisEnabled, interhumanApiKey (Keychain), persistVideoRecordings, autoAnalyzeOnMeetingEnd, includeConversationQualityTimeline
5. ❌ **NOT DONE**: Add settings UI to `SettingsView.swift` — settings exist in code but have no user-facing UI yet
6. ✅ Add tests — 15 model tests + 10 client tests = 25 tests, all passing

**Note**: `VideoCaptureSource` enum is in `VideoCaptureService.swift`, not `SettingsTypes.swift`.

### Phase 2: Diarization Export — ⏳ NOT STARTED

**Goal**: Persist diarization timeline data alongside sessions.

1. ❌ Add `diarization_export.json` writing to `SessionRepository.finalizeSession()`
2. ❌ Create a method to extract `[ExportedSpeakerSegment]` from `DiarizationManager.timeline`
3. ❌ Wire into the existing finalization flow in `LiveSessionController`
4. ✅ Data models exist (`DiarizationExport.swift`) with 8 tests passing

**What's ready**: The `DiarizationExport` and `ExportedSpeakerSegment` types and their tests are done. The wiring into `LiveSessionController.finalizeCurrentSession()` is not.

### Phase 3: Video Capture — 🔧 COMPONENTS BUILT, NOT INTEGRATED

**Goal**: Record video alongside audio when enabled.

1. ✅ Create `Sources/OpenOats/VideoCapture/VideoCaptureService.swift` — Contains `VideoCaptureServiceProtocol`, `VideoCaptureSource` enum, and `VideoCaptureService` class with ScreenCaptureKit + AVFoundation backends. 9 tests passing.
2. ❌ **NOT DONE**: Wire start/stop into meeting lifecycle (`LiveSessionController.startTranscription()` / `finalizeCurrentSession()`)
3. ❌ **NOT DONE**: Add video source picker UI to recording controls
4. ❌ **NOT DONE**: Permission checking and user prompting flow

**What's ready**: The `VideoCaptureService` is a complete, tested standalone component. It has a protocol (`VideoCaptureServiceProtocol`) for DI and a mock for testing. But it's not connected to the meeting lifecycle — nothing starts or stops it.

### Phase 4: Video Segmentation & Upload — 🔧 COMPONENTS BUILT, NOT INTEGRATED

**Goal**: After meeting ends, segment video and upload to Interhuman.

1. ✅ Create `Sources/OpenOats/VideoEditor/VideoSegmentor.swift` — Actor-based video trimming via AVAssetExportSession, filters by minimum 3s duration, produces per-speaker MP4 clips. 7 tests passing.
2. ✅ Create `Sources/OpenOats/SocialAnalysis/SocialAnalysisPipeline.swift` — Orchestrator that converts diarization → video segments → trims → uploads to Interhuman → aggregates results. Handles partial failures. 9 tests passing.
3. ❌ **NOT DONE**: Wire pipeline into meeting finalization flow
4. ❌ **NOT DONE**: Add progress/status to `LiveSessionState`
5. ⚠️ **PARTIAL**: Retry logic exists in InterhumanClient (exponential backoff for rate limiting) but not for network failures or clip re-encoding
6. ❌ **NOT DONE**: Video file re-encoding for clips > 30MB (pipeline checks size but doesn't re-encode)

**What's ready**: `VideoSegmentor` and `SocialAnalysisPipeline` are complete, tested standalone components with protocols for DI. But nothing triggers them — they need to be called from `LiveSessionController.finalizeCurrentSession()`.

### Phase 5: UI & Dashboard — 🔧 VIEWS BUILT, NOT WIRED

**Goal**: Display social signals in transcript and dashboard.

1. ✅ Create `Sources/OpenOats/Views/SocialSignalOverlay.swift` — Signal dots with color-coded categories, time-mapped to utterances
2. ✅ Create `Sources/OpenOats/Views/SocialDashboard.swift` — Full dashboard with speaker cards, conversation quality bars, engagement timeline, summary stats
3. ❌ **NOT DONE**: Wire `SocialSignalOverlay` into `TranscriptView` (load `social_analysis.json`, pass signals to view)
4. ❌ **NOT DONE**: Add "Social Dashboard" button to meeting detail view
5. ❌ **NOT DONE**: Load `social_analysis.json` from session directory for completed sessions

**What's ready**: Both views compile and are self-contained. They accept data as parameters but nothing in the app loads that data or navigates to them.

### Phase 6: Polish & Edge Cases — ⏳ NOT STARTED

1. ❌ Handle video capture permission denial gracefully
2. ❌ Handle app quit during analysis (resume on next launch)
3. ❌ Add "Re-analyze" button for failed analyses
4. ❌ Performance testing with long meetings (60+ minutes)
5. ✅ Diagnostic logging partially done — `Log.video` and `Log.socialAnalysis` categories exist
6. ✅ Retry logic for rate limiting exists in `InterhumanClient`

---

### Implementation Summary

| Component | Status | Tests | Coverage | Integrated? |
|-----------|--------|-------|----------|-------------|
| SocialAnalysisModels (data types) | ✅ Complete | 25 | 100% | Yes (standalone) |
| InterhumanClient (API client) | ✅ Complete | 27 | 96.8% | No (not called anywhere) |
| DiarizationExport (export types) | ✅ Complete | 14 | 100% | No (not persisted) |
| VideoCaptureService | ✅ Complete | 18 | 72.5% | No (not started/stopped) |
| VideoSegmentor | ✅ Complete | 14 | 87.5% | No (not called anywhere) |
| SocialAnalysisPipeline | ✅ Complete | 14 | 89.7% | No (not called anywhere) |
| SocialSignalOverlay (view) | ✅ Complete | — | 0% (SwiftUI) | No (not in TranscriptView) |
| SocialDashboard (view) | ✅ Complete | — | 0% (SwiftUI) | No (no navigation entry) |
| Settings (7 new keys) | ✅ Complete | — | — | No (no settings UI) |
| Logging (2 new categories) | ✅ Complete | — | 100% | Yes |
| **Total Granary-specific** | | **122** | **86.7%** (non-view) | |

> **Coverage methodology**: `swift test --enable-code-coverage` + `llvm-cov`. View files (SwiftUI) are excluded from the non-view target since they require snapshot testing or UI testing frameworks. Platform-dependent code (ScreenCaptureKit, webcam AVFoundation) accounts for most remaining uncovered regions.

**Bottom line**: All standalone components are built and tested (122 Granary tests, 758 total, 0 failures from our code). Non-view logic coverage is 86.7%. None are integrated into the OpenOats meeting lifecycle. The next step is Phase 2–5 integration work.

---

## 13. Risk Register

| Risk | Severity | Likelihood | Mitigation |
|------|----------|------------|------------|
| ScreenCaptureKit permission denial | High | Medium | Clear user-facing explanation; graceful fallback to audio-only |
| Video file too large for 32MB API limit | Medium | High | Re-encode at lower bitrate; calculate target bitrate from duration |
| Clock drift between audio and video | Medium | Medium | Use host clock as common reference; test with long recordings |
| Interhuman API rate limiting | Low | Low | Exponential backoff; queue clips sequentially |
| AVAssetExportSession slow for long clips | Medium | Medium | Use async export; show progress in UI |
| Memory pressure from large video files | High | Medium | Stream to disk via AVAssetWriter; don't hold in memory |
| Diarization timeline not available at finalization | Medium | Low | DiarizationManager.finalize() is called before video segmentation |
| Webcam capture conflicts with existing CameraActivityMonitor | Low | Low | CameraActivityMonitor only reads camera state, doesn't capture |
| FluidAudio namespace collision with `Speaker` | Low | Already handled | OpenOats imports `FluidAudio` but uses its own `Speaker` enum; the `DiarizationManager` bridges them |

---

## 14. Modular Architecture

### 14.1 Design Principles

The Granary extension is designed as a **pluggable pipeline** that integrates into OpenOats without modifying core behavior. All new functionality is behind feature flags and operates independently of the existing transcription/diarization flow.

**Key principles:**

1. **Protocol-based abstractions**: Every major component (video capture, analysis client, pipeline) is defined by a protocol. Implementations can be swapped for testing or future extensions.
2. **Dependency injection**: All services receive their dependencies via initializers. No singletons, no global state.
3. **Actor isolation**: All mutable state is wrapped in Swift actors for thread safety.
4. **Event-driven pipeline**: The analysis pipeline emits status events via `AsyncStream`, allowing the UI to observe progress without tight coupling.
5. **Feature-flag gated**: All new behavior is behind settings toggles. When disabled, zero overhead on existing flows.
6. **Session-scoped storage**: All data lives in the session directory. No cross-session state. Sessions are self-contained.

### 14.2 Module Boundaries

```
┌──────────────────────────────────────────────────────────┐
│                    Existing OpenOats                      │
│  AudioRecorder → TranscriptionEngine → DiarizationManager│
│                    (UNCHANGED)                            │
└──────────────┬───────────────────────────────────────────┘
               │ Extension point: finalization hook
               ▼
┌──────────────────────────────────────────────────────────┐
│                   Granary Extension                        │
│                                                           │
│  ┌─────────────┐   ┌──────────────┐   ┌───────────────┐ │
│  │VideoCapture  │   │Diarization   │   │SocialAnalysis │ │
│  │  Service     │   │  Export      │   │  Pipeline     │ │
│  │  (protocol)  │   │              │   │  (actor)      │ │
│  └──────┬──────┘   └──────┬───────┘   └───────┬───────┘ │
│         │                 │                    │         │
│         ▼                 ▼                    ▼         │
│  ┌─────────────┐   ┌──────────────┐   ┌───────────────┐ │
│  │SCStream /    │   │JSON export   │   │Interhuman     │ │
│  │AVCapture     │   │to session    │   │  Client       │ │
│  │(concrete)    │   │directory     │   │  (protocol)   │ │
│  └─────────────┘   └──────────────┘   └───────┬───────┘ │
│                                               │         │
│                                        ┌──────▼───────┐ │
│                                        │VideoSegmentor│ │
│                                        │  (actor)     │ │
│                                        └──────────────┘ │
└──────────────────────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│                    UI Layer                                │
│  SocialSignalOverlay / SocialDashboard (SwiftUI Views)    │
└──────────────────────────────────────────────────────────┘
```

### 14.3 Extension Points

| Extension Point | Mechanism | Location |
|----------------|-----------|----------|
| Meeting start/stop | `LiveSessionController` hooks | `startTranscription()` / `finalizeCurrentSession()` |
| Video source selection | `VideoSource` protocol | `VideoCapture/VideoSource.swift` |
| Analysis provider | `SocialAnalysisPipelineProtocol` | `SocialAnalysis/SocialAnalysisPipeline.swift` |
| Pipeline status | `AsyncStream<SocialAnalysisPipeline.Status>` | `SocialAnalysis/SocialAnalysisPipeline.swift` |
| Result storage | JSON files in session directory | `Storage/SessionRepository.swift` |

### 14.4 Testability

Every component has a protocol + mock:
- `VideoCaptureServiceProtocol` → `MockVideoCaptureService`
- `InterhumanClientProtocol` → `MockInterhumanClient`
- `VideoSegmentorProtocol` → `MockVideoSegmentor`

Tests use dependency injection exclusively. No mocking frameworks — just protocol conformances.

---

## 15. Open Questions

1. **Should video be opt-in per meeting or a global setting?**
   - Recommendation: Global setting with per-meeting override in the UI. Default: off.

2. **What happens if the user starts a meeting without video, then wants to add it?**
   - Recommendation: Not supported in Phase 1. Video must be enabled before recording starts.

3. **Should we show social signals in real-time during the meeting?**
   - Recommendation: No in Phase 1. Real-time analysis would require continuous uploading and would add latency. Post-meeting analysis is simpler and more reliable.

4. **How do we handle multiple video sources (e.g., screen + webcam)?**
   - Recommendation: One source per meeting in Phase 1. The user chooses in settings.

5. **Should the Social Dashboard be a separate window or a sidebar panel?**
   - Recommendation: Sidebar panel, consistent with the existing Sidecast/suggestions pattern.

6. **How do we handle the Interhuman API key?**
   - Recommendation: Store in Keychain (same pattern as other API keys). Show a setup prompt when social analysis is enabled but no key is configured.

7. **Should we persist trimmed video clips or delete them after analysis?**
   - Recommendation: Configurable setting. Default: delete clips after analysis, keep the full video if `persistVideoRecordings` is true.

8. **What if diarization detects 0 or 1 speakers?**
   - Recommendation: Skip video analysis. Show a message: "Social analysis requires at least 2 detected speakers."

9. **How do we map Interhuman's relative timestamps to absolute meeting times?**
   - The Interhuman API returns `start`/`end` relative to the clip. We add the clip's start time in the meeting to get absolute times.

10. **Should we cache Interhuman results to avoid re-uploading the same clips?**
    - Recommendation: Not in Phase 1. The API is on an unlimited plan. Caching adds complexity with little benefit initially.
