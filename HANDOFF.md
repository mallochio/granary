# Granary — Implementation Handoff Document

> **Date**: 2026-05-07  
> **Status**: All standalone components built and tested (122 tests, 86.7% non-view coverage). None integrated into OpenOats meeting lifecycle. See §5 for integration checklist.
> **Repository**: [mallochio/granary](https://github.com/mallochio/granary) (private fork of OpenOats)

---

## 1. What Was Built

Granary extends OpenOats with video capture, multi-speaker video segmentation, and social signal analysis via the Interhuman API. All new code is modular, protocol-based, and testable.

### New Files Created

| File | Purpose | Tests |
|------|---------|-------|
| `Sources/OpenOats/SocialAnalysis/SocialAnalysisModels.swift` | All Interhuman API data models (15 types) | ✅ 25 tests |
| `Sources/OpenOats/SocialAnalysis/InterhumanClient.swift` | Interhuman API client with retry logic | ✅ 27 tests |
| `Sources/OpenOats/SocialAnalysis/DiarizationExport.swift` | Diarization timeline export types | ✅ 14 tests |
| `Sources/OpenOats/SocialAnalysis/SocialAnalysisPipeline.swift` | Full pipeline orchestrator | ✅ 14 tests |
| `Sources/OpenOats/VideoCapture/VideoCaptureService.swift` | ScreenCaptureKit + AVFoundation capture + `VideoCaptureSource` enum | ✅ 18 tests |
| `Sources/OpenOats/VideoEditor/VideoSegmentor.swift` | Video trimming via AVAssetExportSession | ✅ 14 tests |
| `Sources/OpenOats/Views/SocialSignalOverlay.swift` | Signal dots overlay for transcript | — |
| `Sources/OpenOats/Views/SocialDashboard.swift` | Full analysis dashboard UI | — |
| `SPEC.md` | Detailed technical specification | — |
| `GRANARY_BRIEF.md` | Project overview | — |

### Modified Files

| File | Changes |
|------|---------|
| `Sources/OpenOats/Settings/SettingsStore.swift` | Added 7 new settings for video capture and social analysis |
| `Sources/OpenOats/Utils/Logging.swift` | Added `Log.video` and `Log.socialAnalysis` loggers |

> **Note**: `SettingsTypes.swift` was NOT modified. The `VideoCaptureSource` enum lives in `VideoCaptureService.swift`.

### Test Files

| File | Tests | What's Tested |
|------|-------|---------------|
| `Tests/OpenOatsTests/SocialAnalysisModelsTests.swift` | 25 | Codable round-trip, Comparable sorting, computed properties, edge cases |
| `Tests/OpenOatsTests/InterhumanClientTests.swift` | 10 | File validation, error types, mock behavior |
| `Tests/OpenOatsTests/InterhumanClientDirectTests.swift` | 17 | Real actor with MockURLProtocol, retry logic, MIME types, multipart encoding |
| `Tests/OpenOatsTests/DiarizationExportTests.swift` | 14 | Export construction, queries, Codable, speaker durations |
| `Tests/OpenOatsTests/SocialAnalysisPipelineTests.swift` | 14 | Full pipeline with mocks, partial failures, cancellation, nil clipURL |
| `Tests/OpenOatsTests/VideoCaptureServiceTests.swift` | 9 | Source types, state transitions, mock behavior |
| `Tests/OpenOatsTests/VideoCaptureServiceDirectTests.swift` | 9 | Real AVAssetWriter, CMSampleBuffer creation, state guards, Codable |
| `Tests/OpenOatsTests/VideoSegmentorTests.swift` | 7 | Segment construction, duration filtering, mock behavior |
| `Tests/OpenOatsTests/VideoSegmentorDirectTests.swift` | 7 | Real video creation + AVAssetExportSession trimming |

**Total Granary tests**: 122 (all passing)  
**Total project tests**: 758 (2 pre-existing locale failures)  
**Non-view coverage**: **86.7%**

---

## 2. Architecture

### Design Principles

1. **Protocol-based**: Every component has a protocol enabling dependency injection and mocking:
   - `InterhumanClientProtocol` — Interhuman API
   - `VideoCaptureServiceProtocol` — video recording
   - `VideoSegmentorProtocol` — video trimming
   - `SocialAnalysisPipelineProtocol` — full pipeline orchestrator

2. **Actor isolation**: `InterhumanClient` and `VideoSegmentor` are actors. `VideoCaptureService` is `@MainActor`. `SocialAnalysisPipeline` is a `final class: @unchecked Sendable` with `NSLock` for thread-safe cancellation.

3. **Feature-flagged**: All behavior is behind settings toggles. When disabled, zero overhead on existing flows.

4. **Session-scoped storage**: All data lives in the session directory. No cross-session state.

### Data Flow (once integrated)

```
Meeting Start
  → VideoCaptureService.startRecording(source:)   ← NOT YET WIRED
  → [Existing audio pipeline runs unchanged]

Meeting Stop
  → VideoCaptureService.stopRecording() → full video URL   ← NOT YET WIRED
  → [Existing finalization runs]
  → DiarizationManager.finalize() → timeline
  → Export DiarizationExport.json to session directory      ← NOT YET WIRED
  → If socialAnalysisEnabled && interhumanApiKey set:        ← NOT YET WIRED
      → SocialAnalysisPipeline.analyze(videoURL:, diarizationExport:, ...)
        → VideoSegmentor.segmentVideo() → per-speaker clips
        → For each clip:
            → InterhumanClient.analyze(videoURL:) → signals + engagement
        → Aggregate into SocialAnalysisSession
        → Save social_analysis.json to session directory
```

### Key Types

```swift
// The response from Interhuman API
struct InterhumanAnalysisResult: Codable, Sendable {
    let signals: [InterhumanSignal]       // Agreement, confusion, etc.
    let engagementState: [EngagementState] // Engaged/neutral/disengaged over time
    let conversationQuality: ConversationQuality? // Energy, rapport, etc.
}

// Complete analysis for a meeting
struct SocialAnalysisSession: Codable, Sendable {
    let speakerAnalyses: [SpeakerSocialAnalysis]
    let conversationQuality: ConversationQuality?
    let status: AnalysisCompletionStatus
    var allSignals: [AnnotatedSignal] // Computed: all signals sorted by time
}

// A video segment associated with a speaker
struct SpeakerVideoSegment: Codable, Sendable, Identifiable {
    let speakerKey: String      // "remote_1", etc.
    let startTime: TimeInterval // Absolute meeting time
    let endTime: TimeInterval
    var clipURL: URL?           // Set after trimming
}
```

---

## 3. How to Test

### Run All Tests

```bash
cd /Users/sid/Projects/granary/OpenOats
swift test
```

Expected: 758 total tests, 2 pre-existing failures (locale-dependent number formatting in `KnowledgeBaseTests` — not from our code). All 122 Granary tests pass.

### Run Only Granary Tests

```bash
swift test --filter "SocialAnalysisModelsTests|InterhumanClientTests|InterhumanClientDirectTests|DiarizationExportTests|VideoSegmentorTests|VideoSegmentorDirectTests|SocialAnalysisPipelineTests|VideoCaptureServiceTests|VideoCaptureServiceDirectTests"
```

Expected: 122 tests, 0 failures.

### Measure Code Coverage

```bash
swift test --enable-code-coverage
PROFDATA=$(find .build -name "*.profraw" | head -1 | xargs dirname)/../codecov.profdata
xcrun llvm-profdata merge .build/arm64-apple-macosx/debug/codecov/*.profraw -output /tmp/coverage.profdata
xcrun llvm-cov report \
  .build/arm64-apple-macosx/debug/OpenOatsPackageTests.xctest/Contents/MacOS/OpenOatsPackageTests \
  -instr-profile=/tmp/coverage.profdata \
  -ignore-filename-regex='Tests/.*'
```

Current non-view coverage: **86.7%**

### Test with Real Interhuman API (manual)

1. Get an API key from [interhuman.ai](https://interhuman.ai)
2. Create a small test video file (< 32MB, > 10KB, > 3 seconds)
3. Use the client directly:
   ```swift
   let client = InterhumanClient(apiKey: "your-key-here")
   let result = try await client.analyze(videoURL: testVideoURL, includeConversationQuality: true)
   ```
4. Verify the response contains signals, engagement states, and quality scores

### What You Can't Test Yet

Since nothing is integrated into the meeting lifecycle, you **cannot** test the end-to-end flow (start meeting → record → stop → see analysis). This requires the integration work in §5.

---

## 4. Configuration

### Settings Added (to SettingsStore.swift)

| Setting | Key | Default | Description |
|---------|-----|---------|-------------|
| Video Capture | `videoCaptureEnabled` | `false` | Master toggle for video recording |
| Video Source | `videoCaptureSource` | `.disabled` | Screen, Webcam, or Off |
| Social Analysis | `socialAnalysisEnabled` | `false` | Enable Interhuman analysis |
| API Key | `interhumanApiKey` | `""` | Interhuman API key (stored in Keychain) |
| Persist Video | `persistVideoRecordings` | `false` | Keep video files after analysis |
| Auto Analyze | `autoAnalyzeOnMeetingEnd` | `true` | Start pipeline automatically |
| Quality Timeline | `includeConversationQualityTimeline` | `true` | Request detailed quality data |

> **No settings UI exists yet.** These settings are accessible in code via `settingsStore.videoCaptureEnabled` etc., but there is no UI in `SettingsView.swift` for the user to configure them.

### Interhuman API Details

- **Endpoint**: `POST https://api.interhuman.ai/v1/upload/analyze`
- **Auth**: `Authorization: Bearer <api_key>`
- **File limits**: 10KB – 32MB
- **Formats**: mp4, avi, mov, mkv, mpeg-ts, webm
- **Rate limiting**: Automatic retry with exponential backoff (3 attempts)
- **File size handling**: Clips > 30MB are detected but NOT re-encode yet (see §5)

---

## 5. Integration Checklist — What's Left

The components below are all built and tested in isolation. None are wired into the running app. Here's the exact integration work needed, in priority order:

### 5.1 Settings UI (Quick Win)

- [ ] Add "Granary" section to `SettingsView.swift` with toggles for video capture and social analysis
- [ ] Add Interhuman API key field (secure text) using existing keychain pattern
- [ ] Add video source picker (disabled / screen / webcam)
- [ ] Wire to `settingsStore.videoCaptureEnabled`, etc.

**Files to modify**: `Sources/OpenOats/Views/SettingsView.swift`

### 5.2 Diarization Export Persistence

- [ ] In `LiveSessionController.finalizeCurrentSession()`, after `DiarizationManager.finalize()`, extract the timeline segments
- [ ] Map FluidAudio `DiarizerSegment` → `ExportedSpeakerSegment`
- [ ] Write `diarization_export.json` to the session directory
- [ ] Add tests for the extraction logic

**Files to modify**: `Sources/OpenOats/App/LiveSessionController.swift`

### 5.3 Video Capture Lifecycle

- [ ] In `LiveSessionController.startTranscription()`, if `videoCaptureEnabled`, start `VideoCaptureService.startRecording(source:)`
- [ ] In `LiveSessionController.finalizeCurrentSession()`, stop recording via `VideoCaptureService.stopRecording()`
- [ ] Store the returned video URL in the session directory
- [ ] Add permission checks before starting capture (screen recording, camera)
- [ ] Inject `VideoCaptureService` into `AppContainer`

**Files to modify**: `Sources/OpenOats/App/LiveSessionController.swift`, `Sources/OpenOats/App/AppContainer.swift`

### 5.4 Analysis Pipeline Trigger

- [ ] In `LiveSessionController.finalizeCurrentSession()`, after diarization export, if `socialAnalysisEnabled` and `interhumanApiKey` is set:
  - Call `SocialAnalysisPipeline.analyze(videoURL:diarizationExport:sessionID:outputDirectory:)`
  - Show progress in UI (pipeline emits `PipelineStatus` events)
- [ ] Save `social_analysis.json` to session directory on completion
- [ ] Handle partial failures gracefully (some clips fail, others succeed)

**Files to modify**: `Sources/OpenOats/App/LiveSessionController.swift`

### 5.5 Transcript Signal Overlay

- [ ] In `TranscriptView`, load `social_analysis.json` for completed sessions
- [ ] Pass `AnnotatedSignal` array to `SocialSignalOverlay`
- [ ] For each `UtteranceBubble`, show matching signal dots based on time proximity

**Files to modify**: `Sources/OpenOats/Views/TranscriptView.swift`

### 5.6 Social Dashboard Navigation

- [ ] Add "Social Dashboard" button to meeting detail pane (e.g., in toolbar or sidebar)
- [ ] Load `social_analysis.json` from session directory
- [ ] Present `SocialDashboard` as sheet or sidebar panel

**Files to modify**: `Sources/OpenOats/Views/MeetingDetailPane.swift` or equivalent

### 5.7 Video Re-encoding (Polish)

- [ ] In `SocialAnalysisPipeline`, when a clip exceeds 30MB:
  - Re-encode at lower bitrate using `AVAssetExportSession` with custom preset
  - Calculate target bitrate: `(30 * 8 * 1024 * 1024) / durationSeconds`
  - Upload the re-encoded clip instead

---

## 6. Known Limitations

| Limitation | Impact | Workaround |
|-----------|--------|------------|
| Nothing integrated into app lifecycle | Can't run end-to-end test | Use unit tests with mocks |
| No settings UI | Can't configure from the app | Set values in code or UserDefaults |
| No video re-encoding for >30MB clips | Large clips will be rejected by API | Handled by pipeline (logs error, marks as failed) |
| Clock alignment not tested with long recordings | Potential drift on 60+ min meetings | Needs real-world testing |
| ScreenCaptureKit permission flow not implemented | User gets raw error on denial | Needs UX flow to guide to System Settings |
| `SocialAnalysisPipeline` uses `NSLock` instead of actor | Not idiomatic Swift 6, but works | Could refactor to actor with detached tasks |

---

## 7. File Structure

```
Sources/OpenOats/
├── SocialAnalysis/
│   ├── SocialAnalysisModels.swift      # 15 data types (InterhumanSignal, etc.)
│   ├── InterhumanClient.swift          # API client + VideoCaptureSource enum
│   ├── DiarizationExport.swift         # Diarization timeline export types
│   └── SocialAnalysisPipeline.swift    # Pipeline orchestrator (final class)
├── VideoCapture/
│   └── VideoCaptureService.swift       # ScreenCaptureKit + AVFoundation capture
├── VideoEditor/
│   └── VideoSegmentor.swift            # AVAssetExportSession trimming
├── Views/
│   ├── SocialSignalOverlay.swift       # Signal dots for transcript
│   └── SocialDashboard.swift           # Full analysis dashboard
├── Settings/
│   └── SettingsStore.swift             # Modified: +7 Granary settings
└── Utils/
    └── Logging.swift                   # Modified: +video, +socialAnalysis loggers

Tests/OpenOatsTests/
├── SocialAnalysisModelsTests.swift     (25 tests)
├── InterhumanClientTests.swift         (10 tests)
├── InterhumanClientDirectTests.swift   (17 tests) ← NEW: real actor + MockURLProtocol
├── DiarizationExportTests.swift        (14 tests)
├── SocialAnalysisPipelineTests.swift   (14 tests)
├── VideoCaptureServiceTests.swift      (9 tests)
├── VideoCaptureServiceDirectTests.swift (9 tests) ← NEW: real AVAssetWriter
├── VideoSegmentorTests.swift           (7 tests)
└── VideoSegmentorDirectTests.swift     (7 tests) ← NEW: real video + AVAssetExportSession
```

---

## 8. How to Extend

### Adding a New Social Signal Type

No code changes needed. The Interhuman API returns signal types as strings. The UI colors signals by category:
- **Green**: agreement, confidence, engagement
- **Yellow**: confusion, uncertainty, hesitation
- **Red**: frustration, skepticism
- **Gray**: anything else

To add a new color, update `SignalDot.signalColor` and `SpeakerSignalSummary.colorForSignal()`.

### Adding a New Video Source

1. Add a new case to `VideoCaptureSource` (in `VideoCaptureService.swift`)
2. Implement the capture logic in `VideoCaptureService`
3. Add UI for source selection

### Replacing Interhuman with Another API

1. Create a new class conforming to `InterhumanClientProtocol`
2. Implement `analyze(videoURL:includeConversationQuality:)`
3. Inject it into `SocialAnalysisPipeline`

### Adding Real-Time Analysis

The architecture supports this with minimal changes:
1. During recording, periodically export short video segments
2. Upload them to Interhuman in the background
3. Emit results via `AsyncStream<PipelineStatus>`
4. The UI can observe and update in real time

---

## 9. Dependencies

No new package dependencies were added. All existing dependencies in `Package.swift`:
- **FluidAudio** (0.13.5): Diarization (LS-EEND, already integrated)
- **ScreenCaptureKit** (system): Display/window capture
- **AVFoundation** (system): Webcam capture, video writing/trimming
- **CoreMedia** (system): Sample buffer handling

---

## 10. What to Read First

If you're picking up integration work, read these files in order:

1. **This document** (HANDOFF.md) — overview and checklist
2. **`SPEC.md` §3** — existing OpenOats architecture (how meetings work)
3. **`LiveSessionController.swift`** — where integration hooks go (1400+ lines)
4. **`SocialAnalysisPipeline.swift`** — the orchestrator to wire in
5. **`VideoCaptureService.swift`** — the capture service to start/stop
6. **`DiarizationManager.swift`** — existing diarization (source of timeline data)
7. **`SessionRepository.swift`** — where `diarization_export.json` should be written
