import XCTest
import AVFoundation
@testable import OpenOatsKit

// MARK: - Direct VideoCaptureService Tests

/// Tests the real VideoCaptureService focusing on state management,
/// error handling, and AVAssetWriter (which doesn't need hardware).
@MainActor
final class VideoCaptureServiceDirectTests: XCTestCase {

    private var tempDir: URL!

    override func setUp() {
        super.setUp()
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("VCSvcTests_\(UUID().uuidString)")
        try? FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: tempDir)
        super.tearDown()
    }

    // MARK: - Initial State

    func testInitialState() {
        let service = VideoCaptureService()
        XCTAssertFalse(service.isRecording)
        XCTAssertNil(service.recordingStartDate)
        XCTAssertNil(service.outputURL)
    }

    // MARK: - startRecording Guards

    func testStartRecordingDisabledThrowsNoVideoSource() async {
        let service = VideoCaptureService()
        do {
            try await service.startRecording(source: .disabled)
            XCTFail("Should have thrown noVideoSource")
        } catch let error as VideoCaptureService.VideoCaptureError {
            guard case .noVideoSource = error else {
                XCTFail("Expected noVideoSource, got \(error)")
                return
            }
        } catch {
            XCTFail("Unexpected error type: \(error)")
        }
    }

    // MARK: - stopRecording Guard

    func testStopRecordingWhenNotRecordingThrows() async {
        let service = VideoCaptureService()
        do {
            _ = try await service.stopRecording()
            XCTFail("Should have thrown notRecording")
        } catch let error as VideoCaptureService.VideoCaptureError {
            guard case .notRecording = error else {
                XCTFail("Expected notRecording, got \(error)")
                return
            }
        } catch {
            XCTFail("Unexpected error type: \(error)")
        }
    }

    // MARK: - cancelRecording When Not Recording

    func testCancelRecordingWhenNotRecordingIsNoOp() {
        let service = VideoCaptureService()
        service.cancelRecording()
        XCTAssertFalse(service.isRecording)
        XCTAssertNil(service.outputURL)
        XCTAssertNil(service.recordingStartDate)
    }

    // MARK: - startRecording with Screen Capture (Permission Denied)

    func testStartRecordingPrimaryDisplayThrowsWhenPermissionDenied() async {
        let service = VideoCaptureService()
        do {
            try await service.startRecording(source: .primaryDisplay)
            // If we get here, the system has screen recording permission granted
            _ = try? await service.stopRecording()
        } catch let error as VideoCaptureService.VideoCaptureError {
            switch error {
            case .screenRecordingPermissionDenied, .captureSessionFailed:
                break // Expected on systems without permission
            default:
                XCTFail("Unexpected VideoCaptureError: \(error)")
            }
        } catch {
            // Other errors are acceptable in test environment
        }
    }

    // MARK: - startRecording with Webcam (Permission Denied)

    func testStartRecordingWebcamThrowsWhenPermissionDenied() async {
        let service = VideoCaptureService()
        do {
            try await service.startRecording(source: .webcam)
            _ = try? await service.stopRecording()
        } catch let error as VideoCaptureService.VideoCaptureError {
            switch error {
            case .cameraPermissionDenied, .captureSessionFailed:
                break // Expected
            default:
                XCTFail("Unexpected VideoCaptureError: \(error)")
            }
        } catch {
            // Other errors are acceptable
        }
    }

    // MARK: - VideoCaptureSource Enum

    func testVideoCaptureSourceAllCases() {
        let allCases = VideoCaptureSource.allCases
        XCTAssertEqual(allCases.count, 3)
        XCTAssertTrue(allCases.contains(.disabled))
        XCTAssertTrue(allCases.contains(.primaryDisplay))
        XCTAssertTrue(allCases.contains(.webcam))
    }

    func testVideoCaptureSourceIDs() {
        XCTAssertEqual(VideoCaptureSource.disabled.id, "disabled")
        XCTAssertEqual(VideoCaptureSource.primaryDisplay.id, "primaryDisplay")
        XCTAssertEqual(VideoCaptureSource.webcam.id, "webcam")
    }

    func testVideoCaptureSourceDisplayNames() {
        XCTAssertEqual(VideoCaptureSource.disabled.displayName, "Off")
        XCTAssertEqual(VideoCaptureSource.primaryDisplay.displayName, "Screen")
        XCTAssertEqual(VideoCaptureSource.webcam.displayName, "Webcam")
    }

    // MARK: - VideoCaptureError Descriptions

    func testAllErrorDescriptionsAreNonEmpty() {
        let errors: [VideoCaptureService.VideoCaptureError] = [
            .screenRecordingPermissionDenied,
            .cameraPermissionDenied,
            .captureSessionFailed("test"),
            .noVideoSource,
            .alreadyRecording,
            .notRecording,
        ]
        for error in errors {
            XCTAssertFalse(error.errorDescription?.isEmpty ?? true,
                           "Error description should not be empty for \(error)")
        }
    }

    func testCaptureSessionFailedIncludesMessage() {
        let error = VideoCaptureService.VideoCaptureError.captureSessionFailed("No display found")
        let description = error.errorDescription ?? ""
        XCTAssertTrue(description.contains("No display found"))
    }

    func testErrorEquality() {
        // VideoCaptureError doesn't conform to Equatable, so test via pattern matching
        let noSource: VideoCaptureService.VideoCaptureError = .noVideoSource
        let notRecording: VideoCaptureService.VideoCaptureError = .notRecording
        if case .noVideoSource = noSource {} else { XCTFail("Expected noVideoSource") }
        if case .notRecording = notRecording {} else { XCTFail("Expected notRecording") }
    }

    // MARK: - setupAssetWriter

    func testSetupAssetWriterCreatesWriterAndInput() throws {
        let service = VideoCaptureService()
        let outputURL = tempDir.appendingPathComponent("test_asset_writer.mp4")
        try service.setupAssetWriter(outputURL: outputURL, width: 320, height: 240)
        XCTAssertTrue(FileManager.default.fileExists(atPath: outputURL.path))
    }

    func testSetupAssetWriterWithVariousResolutions() throws {
        let resolutions = [(640, 480), (1920, 1080), (3840, 2160)]
        for (width, height) in resolutions {
            let service = VideoCaptureService()
            let outputURL = tempDir.appendingPathComponent("test_\(width)x\(height).mp4")
            try service.setupAssetWriter(outputURL: outputURL, width: width, height: height)
            XCTAssertTrue(FileManager.default.fileExists(atPath: outputURL.path))
        }
    }

    // MARK: - writeFrame With No Writer

    func testWriteFrameWithNoWriterIsNoOp() {
        let service = VideoCaptureService()
        var pixelBuffer: CVPixelBuffer?
        CVPixelBufferCreate(kCFAllocatorDefault, 160, 120, kCVPixelFormatType_32BGRA, nil, &pixelBuffer)

        guard let pb = pixelBuffer else {
            XCTFail("Failed to create pixel buffer")
            return
        }

        var formatDescription: CMVideoFormatDescription?
        CMVideoFormatDescriptionCreateForImageBuffer(
            allocator: kCFAllocatorDefault,
            imageBuffer: pb,
            formatDescriptionOut: &formatDescription
        )

        guard let fd = formatDescription else {
            XCTFail("Failed to create format description")
            return
        }

        var timing = CMSampleTimingInfo(
            duration: CMTime(value: 1, timescale: 30),
            presentationTimeStamp: .zero,
            decodeTimeStamp: .invalid
        )

        var sampleBuffer: CMSampleBuffer?
        CMSampleBufferCreateReadyWithImageBuffer(
            allocator: kCFAllocatorDefault,
            imageBuffer: pb,
            formatDescription: fd,
            sampleTiming: &timing,
            sampleBufferOut: &sampleBuffer
        )

        guard let sb = sampleBuffer else {
            XCTFail("Failed to create sample buffer")
            return
        }

        // Should not crash — writeFrame guards against nil writer
        service.writeFrame(sampleBuffer: sb)
    }

    // MARK: - VideoCaptureSource Codable

    func testVideoCaptureSourceCodable() throws {
        for source in VideoCaptureSource.allCases {
            let data = try JSONEncoder().encode(source)
            let decoded = try JSONDecoder().decode(VideoCaptureSource.self, from: data)
            XCTAssertEqual(source, decoded)
        }
    }

    // MARK: - VideoCaptureSource Raw Values

    func testVideoCaptureSourceRawValues() {
        XCTAssertEqual(VideoCaptureSource.disabled.rawValue, "disabled")
        XCTAssertEqual(VideoCaptureSource.primaryDisplay.rawValue, "primaryDisplay")
        XCTAssertEqual(VideoCaptureSource.webcam.rawValue, "webcam")
    }

    func testVideoCaptureSourceFromRawValue() {
        XCTAssertEqual(VideoCaptureSource(rawValue: "disabled"), .disabled)
        XCTAssertEqual(VideoCaptureSource(rawValue: "primaryDisplay"), .primaryDisplay)
        XCTAssertEqual(VideoCaptureSource(rawValue: "webcam"), .webcam)
        XCTAssertNil(VideoCaptureSource(rawValue: "invalid"))
    }

    // MARK: - Cancel After Setup

    func testCancelRecordingMultipleTimesIsIdempotent() {
        let service = VideoCaptureService()
        service.cancelRecording()
        service.cancelRecording()
        service.cancelRecording()
        XCTAssertFalse(service.isRecording)
        XCTAssertNil(service.outputURL)
    }
}
