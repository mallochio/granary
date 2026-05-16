import XCTest
@testable import OpenOatsKit

final class SocialAnalysisModelsTests: XCTestCase {

    // MARK: - SignalProbability

    func testSignalProbabilityDecodesFromJSON() throws {
        let json = #"{"type":"agreement","start":0,"end":10,"probability":"high","rationale":"Nodded repeatedly."}"#
        let signal = try JSONDecoder().decode(InterhumanSignal.self, from: json.data(using: .utf8)!)
        XCTAssertEqual(signal.probability, .high)
        XCTAssertEqual(signal.type, "agreement")
        XCTAssertEqual(signal.start, 0)
        XCTAssertEqual(signal.end, 10)
        XCTAssertEqual(signal.rationale, "Nodded repeatedly.")
    }

    func testSignalProbabilityAllCases() {
        XCTAssertEqual(SignalProbability.high.rawValue, "high")
        XCTAssertEqual(SignalProbability.medium.rawValue, "medium")
        XCTAssertEqual(SignalProbability.low.rawValue, "low")
    }

    // MARK: - InterhumanSignal

    func testInterhumanSignalIsIdentifiable() {
        let a = InterhumanSignal(type: "agreement", start: 0, end: 5, probability: .high, rationale: "test")
        let b = InterhumanSignal(type: "agreement", start: 0, end: 5, probability: .high, rationale: "test")
        XCTAssertNotEqual(a.id, b.id)
    }

    func testInterhumanSignalRoundTripsCodable() throws {
        let signal = InterhumanSignal(type: "confidence", start: 3.5, end: 8.2, probability: .medium, rationale: "Steady voice")
        let data = try JSONEncoder().encode(signal)
        let decoded = try JSONDecoder().decode(InterhumanSignal.self, from: data)
        XCTAssertEqual(decoded.type, signal.type)
        XCTAssertEqual(decoded.start, signal.start, accuracy: 0.001)
        XCTAssertEqual(decoded.end, signal.end, accuracy: 0.001)
        XCTAssertEqual(decoded.probability, signal.probability)
        XCTAssertEqual(decoded.rationale, signal.rationale)
    }

    // MARK: - EngagementState

    func testEngagementStateDecodes() throws {
        let json = #"{"start":0,"end":5,"state":"engaged"}"#
        let state = try JSONDecoder().decode(EngagementState.self, from: json.data(using: .utf8)!)
        XCTAssertEqual(state.state, .engaged)
        XCTAssertEqual(state.start, 0)
        XCTAssertEqual(state.end, 5)
    }

    func testEngagementLevelAllCases() {
        XCTAssertEqual(EngagementLevel.engaged.rawValue, "engaged")
        XCTAssertEqual(EngagementLevel.disengaged.rawValue, "disengaged")
        XCTAssertEqual(EngagementLevel.neutral.rawValue, "neutral")
    }

    // MARK: - ConversationQuality

    func testConversationQualityDecodesWithTimeline() throws {
        let json = """
        {
            "overall": {"quality_index": 72, "clarity": 67, "authority": 68, "energy": 80, "rapport": 75, "learning": 70},
            "timeline": [
                {"start": 0, "end": 10, "values": {"quality_index": 70, "clarity": 69, "authority": 70, "energy": 78, "rapport": 77, "learning": 68}}
            ]
        }
        """
        let quality = try JSONDecoder().decode(ConversationQuality.self, from: json.data(using: .utf8)!)
        XCTAssertEqual(quality.overall.qualityIndex, 72)
        XCTAssertEqual(quality.overall.clarity, 67)
        XCTAssertEqual(quality.overall.energy, 80)
        XCTAssertEqual(quality.timeline?.count, 1)
        XCTAssertEqual(quality.timeline?.first?.values.qualityIndex, 70)
    }

    func testConversationQualityDecodesWithoutTimeline() throws {
        let json = """
        {"overall": {"quality_index": 50, "clarity": 50, "authority": 50, "energy": 50, "rapport": 50, "learning": 50}}
        """
        let quality = try JSONDecoder().decode(ConversationQuality.self, from: json.data(using: .utf8)!)
        XCTAssertEqual(quality.overall.qualityIndex, 50)
        XCTAssertNil(quality.timeline)
    }

    // MARK: - InterhumanAnalysisResult

    func testFullResponseDecodes() throws {
        let json = """
        {
            "signals": [
                {"type": "agreement", "start": 0, "end": 10, "probability": "high", "rationale": "Nodded."},
                {"type": "confusion", "start": 5, "end": 15, "probability": "medium", "rationale": "Furrowed brow."}
            ],
            "engagement_state": [
                {"start": 0, "end": 5, "state": "engaged"},
                {"start": 5, "end": 15, "state": "neutral"}
            ],
            "conversation_quality": {
                "overall": {"quality_index": 72, "clarity": 67, "authority": 68, "energy": 80, "rapport": 75, "learning": 70}
            }
        }
        """
        let result = try JSONDecoder().decode(InterhumanAnalysisResult.self, from: json.data(using: .utf8)!)
        XCTAssertEqual(result.signals.count, 2)
        XCTAssertEqual(result.engagementState.count, 2)
        XCTAssertEqual(result.conversationQuality?.overall.qualityIndex, 72)
    }

    func testFullResponseDecodesEmptySignals() throws {
        let json = """
        {"signals": [], "engagement_state": []}
        """
        let result = try JSONDecoder().decode(InterhumanAnalysisResult.self, from: json.data(using: .utf8)!)
        XCTAssertTrue(result.signals.isEmpty)
        XCTAssertTrue(result.engagementState.isEmpty)
        XCTAssertNil(result.conversationQuality)
    }

    // MARK: - SpeakerSocialAnalysis

    func testSpeakerSocialAnalysisRoundTrips() throws {
        let analysis = SpeakerSocialAnalysis(
            id: UUID(),
            speakerKey: "remote_1",
            clipStartTime: 10.0,
            clipEndTime: 25.0,
            signals: [
                InterhumanSignal(type: "agreement", start: 0, end: 5, probability: .high, rationale: "test")
            ],
            engagementStates: [
                EngagementState(start: 0, end: 5, state: .engaged)
            ],
            uploadedAt: Date(timeIntervalSince1970: 1_700_000_000),
            interhumanCorrelationId: "abc-123"
        )
        let data = try JSONEncoder().encode(analysis)
        let decoded = try JSONDecoder().decode(SpeakerSocialAnalysis.self, from: data)
        XCTAssertEqual(decoded.speakerKey, "remote_1")
        XCTAssertEqual(decoded.signals.count, 1)
        XCTAssertEqual(decoded.engagementStates.count, 1)
        XCTAssertEqual(decoded.interhumanCorrelationId, "abc-123")
    }

    // MARK: - SocialAnalysisSession

    func testSocialAnalysisSessionAllSignals() {
        let session = SocialAnalysisSession(
            sessionID: "test-123",
            analyzedAt: Date(),
            videoSource: VideoSourceDescriptor(type: .display, displayName: "Built-in Retina Display", resolution: "1920x1080", durationSeconds: 300, fileSizeBytes: 50_000_000),
            speakerAnalyses: [
                SpeakerSocialAnalysis(
                    id: UUID(), speakerKey: "remote_1", clipStartTime: 0, clipEndTime: 60,
                    signals: [InterhumanSignal(type: "agreement", start: 0, end: 10, probability: .high, rationale: "r1")],
                    engagementStates: [], uploadedAt: Date(), interhumanCorrelationId: nil
                ),
                SpeakerSocialAnalysis(
                    id: UUID(), speakerKey: "remote_2", clipStartTime: 60, clipEndTime: 120,
                    signals: [InterhumanSignal(type: "confusion", start: 0, end: 5, probability: .medium, rationale: "r2")],
                    engagementStates: [], uploadedAt: Date(), interhumanCorrelationId: nil
                ),
            ],
            conversationQuality: nil,
            totalClipsUploaded: 2,
            failedClips: 0,
            status: .completed
        )

        let allSignals = session.allSignals
        XCTAssertEqual(allSignals.count, 2)
        XCTAssertEqual(allSignals[0].speakerKey, "remote_1")
        XCTAssertEqual(allSignals[0].type, "agreement")
        // First signal: absolute time = clipStartTime + signal.start = 0 + 0 = 0
        XCTAssertEqual(allSignals[0].startTime, 0, accuracy: 0.001)
        // Second signal: absolute time = 60 + 0 = 60
        XCTAssertEqual(allSignals[1].startTime, 60, accuracy: 0.001)
    }

    // MARK: - AnalysisCompletionStatus

    func testAnalysisCompletionStatusAllCases() {
        XCTAssertEqual(AnalysisCompletionStatus.completed.rawValue, "completed")
        XCTAssertEqual(AnalysisCompletionStatus.partial.rawValue, "partial")
        XCTAssertEqual(AnalysisCompletionStatus.failed.rawValue, "failed")
        XCTAssertEqual(AnalysisCompletionStatus.cancelled.rawValue, "cancelled")
    }

    // MARK: - VideoSourceDescriptor

    func testVideoSourceDescriptorCodable() throws {
        let descriptor = VideoSourceDescriptor(type: .webcam, displayName: "FaceTime HD Camera", resolution: "1280x720", durationSeconds: 120.5, fileSizeBytes: 15_000_000)
        let data = try JSONEncoder().encode(descriptor)
        let decoded = try JSONDecoder().decode(VideoSourceDescriptor.self, from: data)
        XCTAssertEqual(decoded.type, .webcam)
        XCTAssertEqual(decoded.displayName, "FaceTime HD Camera")
        XCTAssertEqual(decoded.resolution, "1280x720")
        XCTAssertEqual(decoded.durationSeconds, 120.5, accuracy: 0.001)
    }

    // MARK: - AnnotatedSignal

    func testAnnotatedSignalAbsoluteTime() {
        let signal = AnnotatedSignal(
            id: UUID(),
            speakerKey: "remote_1",
            type: "agreement",
            startTime: 15.0,
            endTime: 25.0,
            probability: .high,
            rationale: "test"
        )
        XCTAssertEqual(signal.startTime, 15.0)
        XCTAssertEqual(signal.endTime, 25.0)
    }

    // MARK: - SignalProbability Comparable

    func testSignalProbabilityComparableSorting() {
        let probabilities: [SignalProbability] = [.low, .high, .medium, .low, .high]
        let sorted = probabilities.sorted()
        XCTAssertEqual(sorted, [.high, .high, .medium, .low, .low])
    }

    func testSignalProbabilityComparisonOperators() {
        XCTAssertTrue(SignalProbability.high < SignalProbability.medium)
        XCTAssertTrue(SignalProbability.high < SignalProbability.low)
        XCTAssertTrue(SignalProbability.medium < SignalProbability.low)
        XCTAssertFalse(SignalProbability.low < SignalProbability.high)
        XCTAssertFalse(SignalProbability.medium < SignalProbability.high)
        XCTAssertFalse(SignalProbability.low < SignalProbability.medium)
    }

    func testSignalProbabilitySortOrderConsistency() {
        // Verify transitivity: if a < b and b < c, then a < c
        XCTAssertTrue(SignalProbability.high < SignalProbability.medium)
        XCTAssertTrue(SignalProbability.medium < SignalProbability.low)
        XCTAssertTrue(SignalProbability.high < SignalProbability.low)
    }

    // MARK: - QualityTimelineEntry

    func testQualityTimelineEntryCodable() throws {
        let entry = QualityTimelineEntry(
            start: 10.0,
            end: 20.0,
            values: QualityScores(qualityIndex: 80, clarity: 75, authority: 70, energy: 85, rapport: 80, learning: 72)
        )
        let data = try JSONEncoder().encode(entry)
        let decoded = try JSONDecoder().decode(QualityTimelineEntry.self, from: data)
        XCTAssertEqual(decoded.start, 10.0, accuracy: 0.001)
        XCTAssertEqual(decoded.end, 20.0, accuracy: 0.001)
        XCTAssertEqual(decoded.values.qualityIndex, 80)
    }

    // MARK: - DiarizationExport Additional Tests

    func testDiarizationExportSpeakerDurations() {
        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 0, endTime: 10, confidence: 0.9),
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 20, endTime: 35, confidence: 0.9),
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 10, endTime: 20, confidence: 0.85),
            ],
            variant: "DIHARD III"
        )
        let durations = export.speakerDurations
        XCTAssertEqual(durations["remote_1"] ?? 0, 25.0, accuracy: 0.001) // 10 + 15
        XCTAssertEqual(durations["remote_2"] ?? 0, 10.0, accuracy: 0.001)
    }

    func testDiarizationExportTotalDuration() {
        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 5, endTime: 15, confidence: 0.9),
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 15, endTime: 30, confidence: 0.85),
            ],
            variant: "DIHARD III"
        )
        XCTAssertEqual(export.totalDuration, 25.0, accuracy: 0.001) // 30 - 5
    }

    func testDiarizationExportSpeakerKeysSorted() {
        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 0, endTime: 5, confidence: 0.85),
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 0, endTime: 5, confidence: 0.9),
            ],
            variant: "DIHARD III"
        )
        XCTAssertEqual(export.speakerKeys, ["remote_1", "remote_2"])
    }

    func testDiarizationExportSegmentsForSpeaker() {
        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 20, endTime: 30, confidence: 0.9),
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 10, endTime: 20, confidence: 0.85),
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 0, endTime: 10, confidence: 0.9),
            ],
            variant: "DIHARD III"
        )
        let remote1Segments = export.segments(forSpeakerKey: "remote_1")
        XCTAssertEqual(remote1Segments.count, 2)
        // Should be sorted by startTime
        XCTAssertEqual(remote1Segments[0].startTime, 0, accuracy: 0.001)
        XCTAssertEqual(remote1Segments[1].startTime, 20, accuracy: 0.001)
    }

    func testDiarizationExportEmptyHasNoDuration() {
        let export = DiarizationExport(
            sessionID: "empty", exportedAt: Date(), segments: [], variant: "DIHARD III"
        )
        XCTAssertEqual(export.totalDuration, 0)
        XCTAssertTrue(export.speakerKeys.isEmpty)
        XCTAssertTrue(export.speakerDurations.isEmpty)
    }

    // MARK: - SocialAnalysisSession Sorting

    func testAllSignalsSortedByStartTime() {
        let session = SocialAnalysisSession(
            sessionID: "sort-test",
            analyzedAt: Date(),
            videoSource: VideoSourceDescriptor(type: .display, displayName: "Test", resolution: nil, durationSeconds: 120, fileSizeBytes: 0),
            speakerAnalyses: [
                SpeakerSocialAnalysis(
                    id: UUID(), speakerKey: "remote_2", clipStartTime: 60, clipEndTime: 120,
                    signals: [InterhumanSignal(type: "confusion", start: 0, end: 5, probability: .low, rationale: "r")],
                    engagementStates: [], uploadedAt: Date(), interhumanCorrelationId: nil
                ),
                SpeakerSocialAnalysis(
                    id: UUID(), speakerKey: "remote_1", clipStartTime: 0, clipEndTime: 60,
                    signals: [InterhumanSignal(type: "agreement", start: 10, end: 20, probability: .high, rationale: "r")],
                    engagementStates: [], uploadedAt: Date(), interhumanCorrelationId: nil
                ),
            ],
            conversationQuality: nil,
            totalClipsUploaded: 2,
            failedClips: 0,
            status: .completed
        )

        let signals = session.allSignals
        XCTAssertEqual(signals.count, 2)
        // remote_1 signal: absoluteTime = 0 + 10 = 10
        // remote_2 signal: absoluteTime = 60 + 0 = 60
        // Sorted: remote_1 first, remote_2 second
        XCTAssertEqual(signals[0].speakerKey, "remote_1")
        XCTAssertEqual(signals[0].startTime, 10, accuracy: 0.001)
        XCTAssertEqual(signals[1].speakerKey, "remote_2")
        XCTAssertEqual(signals[1].startTime, 60, accuracy: 0.001)
    }

    // MARK: - InterhumanSignal with Missing ID in JSON

    func testInterhumanSignalDecodesWithMissingID() throws {
        // API responses don't include id — it should be auto-generated
        let json = "{\"type\":\"agreement\",\"start\":0,\"end\":5,\"probability\":\"high\",\"rationale\":\"test\"}"
        let signal = try JSONDecoder().decode(InterhumanSignal.self, from: json.data(using: .utf8)!)
        XCTAssertNotNil(signal.id) // Should have auto-generated UUID
        XCTAssertEqual(signal.type, "agreement")
    }
}
