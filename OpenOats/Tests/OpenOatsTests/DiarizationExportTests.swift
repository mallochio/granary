import XCTest
@testable import OpenOatsKit

final class DiarizationExportTests: XCTestCase {

    // MARK: - ExportedSpeakerSegment

    func testSegmentDuration() {
        let segment = ExportedSpeakerSegment(
            speakerIndex: 0, speakerKey: "remote_1",
            startTime: 10, endTime: 25, confidence: 0.85
        )
        XCTAssertEqual(segment.duration, 15, accuracy: 0.001)
    }

    func testSegmentCodable() throws {
        let segment = ExportedSpeakerSegment(
            speakerIndex: 1, speakerKey: "remote_2",
            startTime: 5.5, endTime: 12.3, confidence: 0.72
        )
        let data = try JSONEncoder().encode(segment)
        let decoded = try JSONDecoder().decode(ExportedSpeakerSegment.self, from: data)
        XCTAssertEqual(decoded.speakerIndex, 1)
        XCTAssertEqual(decoded.speakerKey, "remote_2")
        XCTAssertEqual(decoded.startTime, 5.5, accuracy: 0.001)
        XCTAssertEqual(decoded.endTime, 12.3, accuracy: 0.001)
        XCTAssertEqual(decoded.confidence, 0.72, accuracy: 0.001)
    }

    // MARK: - Diarization Export

    func testSegmentsForSpeaker() {
        let export = makeSampleExport()
        let remote1Segments = export.segments(forSpeakerKey: "remote_1")
        XCTAssertEqual(remote1Segments.count, 2)
        XCTAssertTrue(remote1Segments.allSatisfy { $0.speakerKey == "remote_1" })
        // Should be sorted by startTime
        XCTAssertTrue(remote1Segments[0].startTime <= remote1Segments[1].startTime)
    }

    func testSpeakerKeys() {
        let export = makeSampleExport()
        let keys = export.speakerKeys
        XCTAssertEqual(keys.count, 2)
        XCTAssertTrue(keys.contains("remote_1"))
        XCTAssertTrue(keys.contains("remote_2"))
    }

    func testSpeakerDurations() {
        let export = makeSampleExport()
        let durations = export.speakerDurations
        XCTAssertEqual(durations.count, 2)
        // remote_1: (10-0) + (40-30) = 20
        XCTAssertEqual(durations["remote_1"] ?? 0, 20, accuracy: 0.001)
        // remote_2: (30-10) = 20
        XCTAssertEqual(durations["remote_2"] ?? 0, 20, accuracy: 0.001)
    }

    func testTotalDuration() {
        let export = makeSampleExport()
        // earliest start = 0, latest end = 40
        XCTAssertEqual(export.totalDuration, 40, accuracy: 0.001)
    }

    func testEmptyExport() {
        let export = DiarizationExport(
            sessionID: "empty", exportedAt: Date(),
            segments: [], variant: "DIHARD III"
        )
        XCTAssertTrue(export.speakerKeys.isEmpty)
        XCTAssertTrue(export.speakerDurations.isEmpty)
        XCTAssertEqual(export.totalDuration, 0)
    }

    func testCodableRoundTrip() throws {
        let export = makeSampleExport()
        let data = try JSONEncoder().encode(export)
        let decoded = try JSONDecoder().decode(DiarizationExport.self, from: data)
        XCTAssertEqual(decoded.sessionID, export.sessionID)
        XCTAssertEqual(decoded.variant, export.variant)
        XCTAssertEqual(decoded.segments.count, export.segments.count)
    }

    // MARK: - Helpers

    private func makeSampleExport() -> DiarizationExport {
        DiarizationExport(
            sessionID: "test-session",
            exportedAt: Date(timeIntervalSince1970: 1_700_000_000),
            segments: [
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 0, endTime: 10, confidence: 0.9),
                ExportedSpeakerSegment(speakerIndex: 1, speakerKey: "remote_2", startTime: 10, endTime: 30, confidence: 0.85),
                ExportedSpeakerSegment(speakerIndex: 0, speakerKey: "remote_1", startTime: 30, endTime: 40, confidence: 0.88),
            ],
            variant: "DIHARD III"
        )
    }
}
