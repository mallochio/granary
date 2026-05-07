import Foundation
@preconcurrency import ScreenCaptureKit
@preconcurrency import AVFoundation
@preconcurrency import CoreMedia

// MARK: - Video Source

/// Represents a video capture source the user can select.
enum VideoCaptureSource: String, CaseIterable, Identifiable, Codable, Sendable {
    case disabled
    case primaryDisplay
    case webcam

    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .disabled: return "Off"
        case .primaryDisplay: return "Screen"
        case .webcam: return "Webcam"
        }
    }
}

// MARK: - Video Capture Service Protocol

@MainActor
protocol VideoCaptureServiceProtocol: AnyObject {
    var isRecording: Bool { get }
    var recordingStartDate: Date? { get }
    var outputURL: URL? { get }

    func startRecording(source: VideoCaptureSource) async throws
    func stopRecording() async throws -> URL?
    func cancelRecording()
}

// MARK: - Video Capture Service

/// Captures video from screen or webcam during a meeting.
/// Uses ScreenCaptureKit for display capture, AVFoundation for webcam.
@MainActor
final class VideoCaptureService: VideoCaptureServiceProtocol {

    enum VideoCaptureError: Error, LocalizedError {
        case screenRecordingPermissionDenied
        case cameraPermissionDenied
        case captureSessionFailed(String)
        case noVideoSource
        case alreadyRecording
        case notRecording

        var errorDescription: String? {
            switch self {
            case .screenRecordingPermissionDenied:
                return "Screen recording permission is required. Enable it in System Settings → Privacy & Security → Screen Recording."
            case .cameraPermissionDenied:
                return "Camera permission is required. Enable it in System Settings → Privacy & Security → Camera."
            case .captureSessionFailed(let msg):
                return "Video capture failed: \(msg)"
            case .noVideoSource:
                return "No video source selected."
            case .alreadyRecording:
                return "Video capture is already in progress."
            case .notRecording:
                return "Video capture is not in progress."
            }
        }
    }

    private(set) var isRecording = false
    private(set) var recordingStartDate: Date?
    private(set) var outputURL: URL?

    private var stream: SCStream?
    private var assetWriter: AVAssetWriter?
    private var videoInput: AVAssetWriterInput?
    private var adaptor: AVAssetWriterInputPixelBufferAdaptor?
    private var webcamSession: AVCaptureSession?
    private var captureStartTime: CMTime?
    private var webcamOutputDelegate: WebcamVideoOutput?

    // MARK: - Recording

    func startRecording(source: VideoCaptureSource) async throws {
        guard !isRecording else { throw VideoCaptureError.alreadyRecording }
        guard source != .disabled else { throw VideoCaptureError.noVideoSource }

        let timestamp = Int(Date().timeIntervalSince1970)
        let outputDir = URL(fileURLWithPath: NSTemporaryDirectory())
            .appendingPathComponent("granary_video")
        try FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)
        let fileURL = outputDir.appendingPathComponent("video_\(timestamp).mp4")

        switch source {
        case .primaryDisplay:
            try await startScreenCapture(outputURL: fileURL)
        case .webcam:
            try await startWebcamCapture(outputURL: fileURL)
        case .disabled:
            throw VideoCaptureError.noVideoSource
        }

        outputURL = fileURL
        recordingStartDate = Date()
        isRecording = true
    }

    func stopRecording() async throws -> URL? {
        guard isRecording else { throw VideoCaptureError.notRecording }

        if let scStream = stream {
            try await scStream.stopCapture()
            self.stream = nil
        }

        webcamSession?.stopRunning()
        webcamSession = nil
        webcamOutputDelegate = nil

        if let writer = assetWriter, writer.status == .writing {
            await withCheckedContinuation { (continuation: CheckedContinuation<Void, Never>) in
                videoInput?.markAsFinished()
                writer.finishWriting {
                    continuation.resume()
                }
            }
        }
        assetWriter = nil
        videoInput = nil
        adaptor = nil
        captureStartTime = nil

        let url = outputURL
        isRecording = false
        recordingStartDate = nil
        return url
    }

    func cancelRecording() {
        stream?.stopCapture { _ in }
        stream = nil
        webcamSession?.stopRunning()
        webcamSession = nil
        webcamOutputDelegate = nil
        assetWriter?.cancelWriting()
        assetWriter = nil
        videoInput = nil
        adaptor = nil
        captureStartTime = nil

        if let url = outputURL {
            try? FileManager.default.removeItem(at: url)
        }
        outputURL = nil
        isRecording = false
        recordingStartDate = nil
    }

    // MARK: - Screen Capture

    private func startScreenCapture(outputURL: URL) async throws {
        let hasAccess = CGPreflightScreenCaptureAccess()
        guard hasAccess else {
            throw VideoCaptureError.screenRecordingPermissionDenied
        }

        let availableContent = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let display = availableContent.displays.first else {
            throw VideoCaptureError.captureSessionFailed("No display found")
        }

        let filter = SCContentFilter(display: display, excludingApplications: [], exceptingWindows: [])
        let config = SCStreamConfiguration()
        config.width = display.width
        config.height = display.height
        config.minimumFrameInterval = CMTime(value: 1, timescale: 30)
        config.capturesAudio = false
        config.pixelFormat = kCVPixelFormatType_32BGRA

        try setupAssetWriter(outputURL: outputURL, width: Int(display.width), height: Int(display.height))

        let scStream = SCStream(filter: filter, configuration: config, delegate: nil)
        let videoOutput = ScreenCaptureVideoOutput(owner: self)
        try scStream.addStreamOutput(videoOutput, type: .screen, sampleHandlerQueue: DispatchQueue(label: "com.granary.videoCapture"))
        try await scStream.startCapture()
        self.stream = scStream
    }

    // MARK: - Webcam Capture

    private func startWebcamCapture(outputURL: URL) async throws {
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        if status == .notDetermined {
            let granted = await AVCaptureDevice.requestAccess(for: .video)
            guard granted else { throw VideoCaptureError.cameraPermissionDenied }
        } else if status != .authorized {
            throw VideoCaptureError.cameraPermissionDenied
        }

        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front) else {
            throw VideoCaptureError.captureSessionFailed("No camera found")
        }

        let session = AVCaptureSession()
        session.sessionPreset = .high

        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else {
            throw VideoCaptureError.captureSessionFailed("Cannot add camera input")
        }
        session.addInput(input)

        let videoOutput = AVCaptureVideoDataOutput()
        videoOutput.videoSettings = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
        ]
        let delegate = WebcamVideoOutput(owner: self)
        videoOutput.setSampleBufferDelegate(delegate, queue: DispatchQueue(label: "com.granary.webcamCapture"))
        guard session.canAddOutput(videoOutput) else {
            throw VideoCaptureError.captureSessionFailed("Cannot add video output")
        }
        session.addOutput(videoOutput)
        self.webcamOutputDelegate = delegate

        let desc = device.activeFormat.formatDescription
        let dimensions = CMVideoFormatDescriptionGetDimensions(desc)
        try setupAssetWriter(outputURL: outputURL, width: Int(dimensions.width), height: Int(dimensions.height))

        session.startRunning()
        self.webcamSession = session
    }

    // MARK: - Asset Writer

    private func setupAssetWriter(outputURL: URL, width: Int, height: Int) throws {
        let writer = try AVAssetWriter(outputURL: outputURL, fileType: .mp4)

        let settings: [String: Any] = [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: width,
            AVVideoHeightKey: height,
            AVVideoCompressionPropertiesKey: [
                AVVideoAverageBitRateKey: 2_000_000,
                AVVideoMaxKeyFrameIntervalKey: 30,
            ]
        ]
        let writerInput = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        writerInput.expectsMediaDataInRealTime = true

        let pixelAttrs: [String: Any] = [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: width,
            kCVPixelBufferHeightKey as String: height,
        ]
        let pixelAdaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: writerInput, sourcePixelBufferAttributes: pixelAttrs)

        guard writer.canAdd(writerInput) else {
            throw VideoCaptureError.captureSessionFailed("Cannot add writer input")
        }
        writer.add(writerInput)

        guard writer.startWriting() else {
            throw VideoCaptureError.captureSessionFailed("Cannot start writing: \(writer.error?.localizedDescription ?? "unknown")")
        }

        self.assetWriter = writer
        self.videoInput = writerInput
        self.adaptor = pixelAdaptor
    }

    // MARK: - Frame Writing (called from output delegates)

    func writeFrame(sampleBuffer: CMSampleBuffer) {
        guard let writerInput = videoInput,
              let pixelAdaptor = adaptor,
              let writer = assetWriter,
              writer.status == .writing else { return }

        let pts = CMSampleBufferGetPresentationTimeStamp(sampleBuffer)
        if captureStartTime == nil {
            captureStartTime = pts
            writer.startSession(atSourceTime: pts)
        }

        guard writerInput.isReadyForMoreMediaData,
              let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

        pixelAdaptor.append(pixelBuffer, withPresentationTime: pts)
    }
}

// MARK: - ScreenCaptureKit Video Output Delegate

private final class ScreenCaptureVideoOutput: NSObject, SCStreamOutput, @unchecked Sendable {
    private let owner: VideoCaptureService

    init(owner: VideoCaptureService) {
        self.owner = owner
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard type == .screen else { return }
        Task { @MainActor [weak self] in
            self?.owner.writeFrame(sampleBuffer: sampleBuffer)
        }
    }
}

// MARK: - Webcam Video Output Delegate

private final class WebcamVideoOutput: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let owner: VideoCaptureService

    init(owner: VideoCaptureService) {
        self.owner = owner
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        Task { @MainActor [weak self] in
            self?.owner.writeFrame(sampleBuffer: sampleBuffer)
        }
    }
}
