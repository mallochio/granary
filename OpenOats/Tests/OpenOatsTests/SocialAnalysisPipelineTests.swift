import XCTest
@testable import OpenOatsKit

final class SocialAnalysisPipelineTests: XCTestCase {

    // MARK: - Segments From Diarization

    func testSegmentsFromDiarizationFiltersShort() {
        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 0, endTime: 2, confidence: 0.9),    // 2s — too short
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 5, endTime: 20, confidence: 0.9),   // 15s — ok
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 20, endTime: 22, confidence: 0.85),  // 2s — too short
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 25, endTime: 60, confidence: 0.85),  // 35s — ok
            ],
            variant: "DIHARD III"
        )

        let segments = SocialAnalysisPipeline.segmentsFromDiarization(export)
        XCTAssertEqual(segments.count, 2)
        XCTAssertEqual(segments[0].speakerKey, "remote_1")
        XCTAssertEqual(segments[0].startTime, 5, accuracy: 0.001)
        XCTAssertEqual(segments[1].speakerKey, "remote_2")
        XCTAssertEqual(segments[1].startTime, 25, accuracy: 0.001)
    }

    func testSegmentsFromDiarizationSortedByTime() {
        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 20, endTime: 30, confidence: 0.85),
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 5, endTime: 15, confidence: 0.9),
            ],
            variant: "DIHARD III"
        )

        let segments = SocialAnalysisPipeline.segmentsFromDiarization(export)
        XCTAssertEqual(segments.count, 2)
        XCTAssertEqual(segments[0].startTime, 5, accuracy: 0.001)
        XCTAssertEqual(segments[1].startTime, 20, accuracy: 0.001)
    }

    func testSegmentsFromEmptyDiarization() {
        let export = DiarizationExport(
            sessionID: "empty", exportedAt: Date(), segments: [], variant: "DIHARD III"
        )
        let segments = SocialAnalysisPipeline.segmentsFromDiarization(export)
        XCTAssertTrue(segments.isEmpty)
    }

    // MARK: - Constants

    func testMinimumClipDuration() {
        XCTAssertEqual(SocialAnalysisPipeline.minimumClipDuration, 3.0)
    }

    func testDirectUploadLimit() {
        XCTAssertEqual(SocialAnalysisPipeline.directUploadLimitBytes, 30 * 1024 * 1024)
    }

    // MARK: - Pipeline Status

    func testPipelineStatusEquality() {
        XCTAssertEqual(PipelineStatus.idle, PipelineStatus.idle)
        XCTAssertEqual(PipelineStatus.cancelled, PipelineStatus.cancelled)
        XCTAssertEqual(PipelineStatus.failed("test"), PipelineStatus.failed("test"))
        XCTAssertNotEqual(PipelineStatus.idle, PipelineStatus.cancelled)
        XCTAssertNotEqual(PipelineStatus.failed("a"), PipelineStatus.failed("b"))
    }

    // MARK: - Integration with Mocks

    func testPipelineWithEmptyDiarizationReturnsCompletedSession() async throws {
        let mockClient = MockInterhumanClient()
        let mockSegmentor = MockVideoSegmentor()
        let pipeline = SocialAnalysisPipeline(interhumanClient: mockClient, segmentor: mockSegmentor)

        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("video_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 1024).write(to: tmp)
        defer { try? FileManager.default.removeItem(at: tmp) }

        let outputDir = FileManager.default.temporaryDirectory.appendingPathComponent("output_\(UUID().uuidString)")

        let emptyExport = DiarizationExport(
            sessionID: "test", exportedAt: Date(), segments: [], variant: "DIHARD III"
        )

        let result = try await pipeline.analyze(
            videoURL: tmp,
            diarizationExport: emptyExport,
            sessionID: "test",
            outputDirectory: outputDir
        )

        XCTAssertEqual(result.status, .completed)
        XCTAssertTrue(result.speakerAnalyses.isEmpty)
        XCTAssertEqual(result.totalClipsUploaded, 0)
        XCTAssertEqual(result.failedClips, 0)
    }

    func testPipelineWithSegmentsUsesSegmentorAndClient() async throws {
        let mockClient = MockInterhumanClient()
        let mockSegmentor = MockVideoSegmentor()

        // Set up mock segmentor to return one trimmed clip
        var trimmedSegment = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 5, endTime: 20)
        let clipURL = FileManager.default.temporaryDirectory.appendingPathComponent("clip_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 1024).write(to: clipURL)
        defer { try? FileManager.default.removeItem(at: clipURL) }
        trimmedSegment.clipURL = clipURL
        mockSegmentor.segmentResult = .success([trimmedSegment])

        // Set up mock client to return analysis
        let expectedAnalysis = InterhumanAnalysisResult(
            signals: [InterhumanSignal(type: "agreement", start: 0, end: 5, probability: .high, rationale: "test")],
            engagementState: [EngagementState(start: 0, end: 5, state: .engaged)],
            conversationQuality: ConversationQuality(
                overall: QualityScores(qualityIndex: 72, clarity: 67, authority: 68, energy: 80, rapport: 75, learning: 70),
                timeline: nil
            )
        )
        mockClient.analyzeResult = .success(expectedAnalysis)

        let pipeline = SocialAnalysisPipeline(interhumanClient: mockClient, segmentor: mockSegmentor)

        let videoURL = FileManager.default.temporaryDirectory.appendingPathComponent("full_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 1024).write(to: videoURL)
        defer { try? FileManager.default.removeItem(at: videoURL) }

        let outputDir = FileManager.default.temporaryDirectory.appendingPathComponent("output_\(UUID().uuidString)")

        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 5, endTime: 20, confidence: 0.9)
            ],
            variant: "DIHARD III"
        )

        let result = try await pipeline.analyze(
            videoURL: videoURL,
            diarizationExport: export,
            sessionID: "test",
            outputDirectory: outputDir
        )

        XCTAssertEqual(result.status, .completed)
        XCTAssertEqual(result.speakerAnalyses.count, 1)
        XCTAssertEqual(result.speakerAnalyses[0].speakerKey, "remote_1")
        XCTAssertEqual(result.speakerAnalyses[0].signals.count, 1)
        XCTAssertEqual(result.speakerAnalyses[0].signals[0].type, "agreement")
        XCTAssertNotNil(result.conversationQuality)
        XCTAssertEqual(result.conversationQuality?.overall.qualityIndex, 72)
        XCTAssertEqual(result.totalClipsUploaded, 1)
        XCTAssertEqual(result.failedClips, 0)
        XCTAssertEqual(mockSegmentor.segmentCallCount, 1)
        XCTAssertEqual(mockClient.analyzeCallCount, 1)
    }

    func testPipelineHandlesClientFailureGracefully() async throws {
        let mockClient = MockInterhumanClient()
        let mockSegmentor = MockVideoSegmentor()

        var trimmedSegment = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 5, endTime: 20)
        let clipURL = FileManager.default.temporaryDirectory.appendingPathComponent("clip_fail_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 1024).write(to: clipURL)
        defer { try? FileManager.default.removeItem(at: clipURL) }
        trimmedSegment.clipURL = clipURL
        mockSegmentor.segmentResult = .success([trimmedSegment])

        mockClient.analyzeResult = .failure(InterhumanError.invalidResponse(statusCode: 500, body: "Server error"))

        let pipeline = SocialAnalysisPipeline(interhumanClient: mockClient, segmentor: mockSegmentor)

        let videoURL = FileManager.default.temporaryDirectory.appendingPathComponent("full_fail_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 1024).write(to: videoURL)
        defer { try? FileManager.default.removeItem(at: videoURL) }

        let outputDir = FileManager.default.temporaryDirectory.appendingPathComponent("output_fail_\(UUID().uuidString)")

        let export = DiarizationExport(
            sessionID: "test", exportedAt: Date(),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 5, endTime: 20, confidence: 0.9)
            ],
            variant: "DIHARD III"
        )

        let result = try await pipeline.analyze(
            videoURL: videoURL,
            diarizationExport: export,
            sessionID: "test",
            outputDirectory: outputDir
        )

        // All clips failed → status is .failed
        XCTAssertEqual(result.status, .failed)
        XCTAssertEqual(result.failedClips, 1)
        XCTAssertEqual(result.totalClipsUploaded, 0)
        XCTAssertTrue(result.speakerAnalyses.isEmpty)
    }
}
