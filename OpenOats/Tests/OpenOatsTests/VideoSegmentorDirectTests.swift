import XCTest
import AVFoundation
@testable import OpenOatsKit

// MARK: - Real Video Test Helpers

/// Creates a minimal valid .mp4 video file programmatically using AVAssetWriter.
private func createTestVideo(at url: URL, durationSeconds: Double, fps: Int32 = 10) async throws {
    let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)

    let settings: [String: Any] = [
        AVVideoCodecKey: AVVideoCodecType.h264,
        AVVideoWidthKey: 160,
        AVVideoHeightKey: 120,
    ]
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
    input.expectsMediaDataInRealTime = false
    writer.add(input)

    guard writer.startWriting() else {
        throw writer.error ?? NSError(domain: "TestVideo", code: -1)
    }
    writer.startSession(atSourceTime: .zero)

    let frameDuration = CMTime(value: 1, timescale: fps)
    let totalFrames = Int(durationSeconds * Double(fps))

    // Wait for input to be ready
    while !input.isReadyForMoreMediaData {
        try await Task.sleep(for: .milliseconds(10))
    }

    for i in 0..<totalFrames {
        let pts = CMTimeMultiply(frameDuration, multiplier: Int32(i))

        // Create a simple pixel buffer
        var pixelBuffer: CVPixelBuffer?
        let attrs: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: 160,
            kCVPixelBufferHeightKey as String: 120,
        ]
        CVPixelBufferCreate(kCFAllocatorDefault, 160, 120, kCVPixelFormatType_32BGRA, attrs as CFDictionary, &pixelBuffer)

        guard let pb = pixelBuffer else { continue }

        // Create CMSampleBuffer from pixel buffer
        var formatDescription: CMVideoFormatDescription?
        CMVideoFormatDescriptionCreateForImageBuffer(
            allocator: kCFAllocatorDefault,
            imageBuffer: pb,
            formatDescriptionOut: &formatDescription
        )

        guard let fd = formatDescription else { continue }

        var timing = CMSampleTimingInfo(
            duration: frameDuration,
            presentationTimeStamp: pts,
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

        guard let sb = sampleBuffer else { continue }

        // Wait for input readiness
        while !input.isReadyForMoreMediaData {
            try await Task.sleep(for: .milliseconds(10))
        }

        input.append(sb)
    }

    input.markAsFinished()
    await writer.finishWriting()

    guard writer.status == .completed else {
        throw writer.error ?? NSError(domain: "TestVideo", code: -2)
    }
}

// MARK: - Direct VideoSegmentor Tests

/// Tests the real VideoSegmentor actor with actual video files.
final class VideoSegmentorDirectTests: XCTestCase {

    private var tempDir: URL!

    override func setUp() {
        super.setUp()
        tempDir = FileManager.default.temporaryDirectory
            .appendingPathComponent("VideoSegmentorTests_\(UUID().uuidString)")
        try? FileManager.default.createDirectory(at: tempDir, withIntermediateDirectories: true)
    }

    override func tearDown() {
        try? FileManager.default.removeItem(at: tempDir)
        super.tearDown()
    }

    // MARK: - Real Video Trimming

    func testSegmentVideoWithRealVideoTrimsClips() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 10.0)

        let outputDir = tempDir.appendingPathComponent("clips")

        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 1.0, endTime: 4.0),
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 5.0, endTime: 9.0),
        ]

        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: segments,
            outputDirectory: outputDir,
            minimumDuration: 3.0
        )

        XCTAssertEqual(results.count, 2, "Should produce 2 trimmed clips")
        XCTAssertEqual(results[0].speakerKey, "remote_1")
        XCTAssertEqual(results[1].speakerKey, "remote_2")

        for result in results {
            XCTAssertNotNil(result.clipURL, "Clip URL should be set after trimming")
            if let url = result.clipURL {
                XCTAssertTrue(FileManager.default.fileExists(atPath: url.path), "Clip file should exist")
            }
        }
    }

    func testSegmentVideoFiltersShortSegments() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 15.0)

        let outputDir = tempDir.appendingPathComponent("clips")

        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0.0, endTime: 2.0),  // 2s — too short
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 3.0, endTime: 10.0),  // 7s — ok
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 10.0, endTime: 11.5), // 1.5s — too short
        ]

        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: segments,
            outputDirectory: outputDir,
            minimumDuration: 3.0
        )

        XCTAssertEqual(results.count, 1)
        XCTAssertEqual(results[0].speakerKey, "remote_1")
        XCTAssertEqual(results[0].startTime, 3.0, accuracy: 0.001)
        XCTAssertEqual(results[0].endTime, 10.0, accuracy: 0.001)
    }

    func testSegmentVideoWithEmptySegmentsReturnsEmpty() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 5.0)

        let outputDir = tempDir.appendingPathComponent("clips")
        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: [],
            outputDirectory: outputDir,
            minimumDuration: 3.0
        )

        XCTAssertTrue(results.isEmpty)
    }

    func testSegmentVideoAllSegmentsBelowMinimumReturnsEmpty() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 10.0)

        let outputDir = tempDir.appendingPathComponent("clips")
        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0.0, endTime: 1.0),
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 5.0, endTime: 6.5),
        ]

        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: segments,
            outputDirectory: outputDir,
            minimumDuration: 3.0
        )

        XCTAssertTrue(results.isEmpty)
    }

    // MARK: - Error Cases

    func testSegmentVideoSourceNotReadableThrows() async {
        let nonexistent = tempDir.appendingPathComponent("nonexistent.mp4")
        let outputDir = tempDir.appendingPathComponent("clips")
        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0, endTime: 5)
        ]

        let segmentor = VideoSegmentor()
        do {
            _ = try await segmentor.segmentVideo(
                videoURL: nonexistent,
                segments: segments,
                outputDirectory: outputDir,
                minimumDuration: 3.0
            )
            XCTFail("Should have thrown sourceNotReadable")
        } catch {
            // Either sourceNotReadable or an AVFoundation error is acceptable
            if let segError = error as? VideoSegmentor.VideoSegmentorError {
                guard case .sourceNotReadable = segError else {
                    XCTFail("Expected sourceNotReadable, got \(segError)")
                    return
                }
            }
            // Other errors (AVFoundation) are acceptable for nonexistent files
        }
    }

    func testSegmentVideoCreatesOutputDirectory() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 8.0)

        let outputDir = tempDir.appendingPathComponent("nested/subdirectory/clips")
        XCTAssertFalse(FileManager.default.fileExists(atPath: outputDir.path))

        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 1.0, endTime: 5.0),
        ]

        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: segments,
            outputDirectory: outputDir,
            minimumDuration: 3.0
        )

        XCTAssertTrue(FileManager.default.fileExists(atPath: outputDir.path))
        XCTAssertEqual(results.count, 1)
    }

    // MARK: - Segmentor Error Descriptions

    func testVideoSegmentorErrorDescriptions() {
        let errors: [VideoSegmentor.VideoSegmentorError] = [
            .exportFailed("test error"),
            .sourceNotReadable,
            .outputDirectoryNotWritable,
        ]
        for error in errors {
            XCTAssertFalse(error.errorDescription?.isEmpty ?? true,
                           "Error description should not be empty for \(error)")
        }
    }

    // MARK: - Custom Minimum Duration

    func testSegmentVideoRespectsCustomMinimumDuration() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 20.0)

        let outputDir = tempDir.appendingPathComponent("clips")
        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 0.0, endTime: 5.0),  // 5s
            SpeakerVideoSegment(speakerKey: "remote_2", startTime: 5.0, endTime: 9.0),   // 4s
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 10.0, endTime: 12.0), // 2s
        ]

        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: segments,
            outputDirectory: outputDir,
            minimumDuration: 5.0
        )

        XCTAssertEqual(results.count, 1)
        XCTAssertEqual(results[0].speakerKey, "remote_1")
    }

    // MARK: - Clip Duration Accuracy

    func testTrimmedClipPreservesSegmentTiming() async throws {
        let sourceURL = tempDir.appendingPathComponent("source.mp4")
        try await createTestVideo(at: sourceURL, durationSeconds: 10.0)

        let outputDir = tempDir.appendingPathComponent("clips")
        let segments = [
            SpeakerVideoSegment(speakerKey: "remote_1", startTime: 2.0, endTime: 6.0),
        ]

        let segmentor = VideoSegmentor()
        let results = try await segmentor.segmentVideo(
            videoURL: sourceURL,
            segments: segments,
            outputDirectory: outputDir,
            minimumDuration: 3.0
        )

        XCTAssertEqual(results.count, 1)
        XCTAssertEqual(results[0].startTime, 2.0, accuracy: 0.001)
        XCTAssertEqual(results[0].endTime, 6.0, accuracy: 0.001)
        XCTAssertEqual(results[0].duration, 4.0, accuracy: 0.001)
    }
}
