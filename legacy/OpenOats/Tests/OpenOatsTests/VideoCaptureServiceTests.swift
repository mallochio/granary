import XCTest
@testable import OpenOatsKit

// MARK: - Mock Video Capture Service

@MainActor
final class MockVideoCaptureService: VideoCaptureServiceProtocol {
    var isRecording = false
    var recordingStartDate: Date?
    var outputURL: URL?

    var startRecordingCalls: [VideoCaptureSource] = []
    var stopRecordingCalls = 0
    var cancelRecordingCalls = 0

    var startRecordingError: Error?
    var stopRecordingResult: URL?

    func startRecording(source: VideoCaptureSource) async throws {
        startRecordingCalls.append(source)
        if let error = startRecordingError { throw error }
        isRecording = true
        recordingStartDate = Date()
        outputURL = URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("mock_video.mp4")
    }

    func stopRecording() async throws -> URL? {
        stopRecordingCalls += 1
        isRecording = false
        recordingStartDate = nil
        let url = stopRecordingResult ?? outputURL
        outputURL = nil
        return url
    }

    func cancelRecording() {
        cancelRecordingCalls += 1
        isRecording = false
        recordingStartDate = nil
        outputURL = nil
    }
}

// MARK: - Tests

@MainActor
final class VideoCaptureServiceTests: XCTestCase {

    // MARK: - VideoCaptureSource

    func testVideoCaptureSourceAllCases() {
        let allCases = VideoCaptureSource.allCases
        XCTAssertEqual(allCases.count, 3)
        XCTAssertTrue(allCases.contains(.disabled))
        XCTAssertTrue(allCases.contains(.primaryDisplay))
        XCTAssertTrue(allCases.contains(.webcam))
    }

    func testVideoCaptureSourceDisplayNames() {
        XCTAssertEqual(VideoCaptureSource.disabled.displayName, "Off")
        XCTAssertEqual(VideoCaptureSource.primaryDisplay.displayName, "Screen")
        XCTAssertEqual(VideoCaptureSource.webcam.displayName, "Webcam")
    }

    func testVideoCaptureSourceIDs() {
        XCTAssertEqual(VideoCaptureSource.disabled.id, "disabled")
        XCTAssertEqual(VideoCaptureSource.primaryDisplay.id, "primaryDisplay")
        XCTAssertEqual(VideoCaptureSource.webcam.id, "webcam")
    }

    func testVideoCaptureSourceCodable() throws {
        for source in VideoCaptureSource.allCases {
            let data = try JSONEncoder().encode(source)
            let decoded = try JSONDecoder().decode(VideoCaptureSource.self, from: data)
            XCTAssertEqual(decoded, source)
        }
    }

    // MARK: - VideoCaptureError

    func testVideoCaptureErrorDescriptions() {
        let errors: [VideoCaptureService.VideoCaptureError] = [
            .screenRecordingPermissionDenied,
            .cameraPermissionDenied,
            .captureSessionFailed("test"),
            .noVideoSource,
            .alreadyRecording,
            .notRecording,
        ]
        for error in errors {
            XCTAssertFalse(error.errorDescription?.isEmpty ?? true, "Error description should not be empty for \(error)")
        }
    }

    // MARK: - Mock Service Behavior

    func testMockServiceStartAndStop() async throws {
        let mock = MockVideoCaptureService()
        XCTAssertFalse(mock.isRecording)

        try await mock.startRecording(source: .primaryDisplay)
        XCTAssertTrue(mock.isRecording)
        XCTAssertNotNil(mock.recordingStartDate)
        XCTAssertNotNil(mock.outputURL)
        XCTAssertEqual(mock.startRecordingCalls.count, 1)

        let url = try await mock.stopRecording()
        XCTAssertFalse(mock.isRecording)
        XCTAssertNil(mock.recordingStartDate)
        XCTAssertNotNil(url)
        XCTAssertEqual(mock.stopRecordingCalls, 1)
    }

    func testMockServiceCancel() async throws {
        let mock = MockVideoCaptureService()
        try await mock.startRecording(source: .webcam)
        XCTAssertTrue(mock.isRecording)

        mock.cancelRecording()
        XCTAssertFalse(mock.isRecording)
        XCTAssertNil(mock.outputURL)
        XCTAssertEqual(mock.cancelRecordingCalls, 1)
    }

    func testMockServiceStartError() async {
        let mock = MockVideoCaptureService()
        mock.startRecordingError = VideoCaptureService.VideoCaptureError.screenRecordingPermissionDenied

        do {
            try await mock.startRecording(source: .primaryDisplay)
            XCTFail("Should have thrown")
        } catch {
            guard case VideoCaptureService.VideoCaptureError.screenRecordingPermissionDenied = error else {
                XCTFail("Expected screenRecordingPermissionDenied, got \(error)")
                return
            }
        }
        XCTAssertFalse(mock.isRecording)
    }

    func testMockServiceStopResult() async throws {
        let mock = MockVideoCaptureService()
        let expectedURL = URL(fileURLWithPath: "/tmp/custom_result.mp4")
        mock.stopRecordingResult = expectedURL
        try await mock.startRecording(source: .primaryDisplay)

        let url = try await mock.stopRecording()
        XCTAssertEqual(url, expectedURL)
    }
}
