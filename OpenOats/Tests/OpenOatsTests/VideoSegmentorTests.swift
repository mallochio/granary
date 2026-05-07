import XCTest
@testable import OpenOatsKit

// MARK: - Mock Video Segmentor

final class MockVideoSegmentor: VideoSegmentorProtocol, @unchecked Sendable {
    var segmentResult: Result<[SpeakerVideoSegment], Error>?
    var segmentCalls: [(URL, [SpeakerVideoSegment], URL, TimeInterval)] = []
    var segmentCallCount: Int { segmentCalls.count }

    func segmentVideo(
        videoURL: URL,
        segments: [SpeakerVideoSegment],
        outputDirectory: URL,
        minimumDuration: TimeInterval
    ) async throws -> [SpeakerVideoSegment] {
        segmentCalls.append((videoURL, segments, outputDirectory, minimumDuration))
        switch segmentResult! {
        case .success(let result): return result
        case .failure(let error): throw error
        }
    }
}

// MARK: - Tests

final class VideoSegmentorTests: XCTestCase {

    // MARK: - SpeakerVideoSegment

    func testSegmentDuration() {
        let segment = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 10, endTime: 25)
        XCTAssertEqual(segment.duration, 15, accuracy: 0.001)
    }

    func testSegmentHasID() {
        let a = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0, endTime: 5)
        let b = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0, endTime: 5)
        XCTAssertNotEqual(a.id, b.id)
    }

    func testSegmentClipURLInitiallyNil() {
        let segment = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0, endTime: 5)
        XCTAssertNil(segment.clipURL)
    }

    func testSegmentCodable() throws {
        var segment = SpeakerVideoSegment(speakerKey: "remote_1", startTime: 5.5, endTime: 12.3)
        segment.clipURL = URL(fileURLWithPath: "/tmp/test.mp4")
        let data = try JSONEncoder().encode(segment)
        let decoded = try JSONDecoder().decode(SpeakerVideoSegment.self, from: data)
        XCTAssertEqual(decoded.speakerKey, "remote_1")
        XCTAssertEqual(decoded.startTime, 5.5, accuracy: 0.001)
        XCTAssertEqual(decoded.endTime, 12.3, accuracy: 0.001)
        XCTAssertEqual(decoded.clipURL, URL(fileURLWithPath: "/tmp/test.mp4"))
    }

    // MARK: - Mock Segmentor

    func testMockSegmentorReturnsSuccess() async throws {
        let mock = MockVideoSegmentor()
        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0, endTime: 10),
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 10, endTime: 20),
        ]
        var result1 = segments[0]
        result1.clipURL = URL(fileURLWithPath: "/tmp/clip1.mp4")
        mock.segmentResult = .success([result1])

        let tmp = FileManager.default.temporaryDirectory.appendingPathComponent("video_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 1024).write(to: tmp)
        defer { try? FileManager.default.removeItem(at: tmp) }

        let outputDir = FileManager.default.temporaryDirectory.appendingPathComponent("clips_\(UUID().uuidString)")
        let results = try await mock.segmentVideo(videoURL: tmp, segments: segments, outputDirectory: outputDir, minimumDuration: 3.0)
        XCTAssertEqual(results.count, 1)
        XCTAssertEqual(results[0].clipURL?.path, "/tmp/clip1.mp4")
        XCTAssertEqual(mock.segmentCallCount, 1)
    }

    // MARK: - VideoSegmentor Error Descriptions

    func testVideoSegmentorErrorDescriptions() {
        let errors: [VideoSegmentor.VideoSegmentorError] = [
            .exportFailed("test error"),
            .sourceNotReadable,
            .outputDirectoryNotWritable,
        ]
        for error in errors {
            XCTAssertFalse(error.errorDescription?.isEmpty ?? true, "Error description should not be empty")
        }
    }

    // MARK: - Segment Filtering Logic

    func testSegmentsFilteredByDuration() {
        // Segments shorter than 3 seconds should be filtered
        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0, endTime: 2),    // 2s — too short
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 5, endTime: 20),   // 15s — ok
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 20, endTime: 22),  // 2s — too short
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 25, endTime: 60),  // 35s — ok
        ]
        let minimumDuration: TimeInterval = 3.0
        let eligible = segments.filter { $0.duration >= minimumDuration }
        XCTAssertEqual(eligible.count, 2)
        XCTAssertEqual(eligible[0].startTime, 5)
        XCTAssertEqual(eligible[1].startTime, 25)
    }
}
