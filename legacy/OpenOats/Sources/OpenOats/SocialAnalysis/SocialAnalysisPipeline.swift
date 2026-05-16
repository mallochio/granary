import Foundation

// MARK: - Social Analysis Provider Protocol

/// Protocol for the social analysis provider, enabling mocking and future extensions.
protocol SocialAnalysisProvider: Sendable {
    /// Run the full analysis pipeline.
    func analyze(
        videoURL: URL,
        diarizationExport: DiarizationExport,
        sessionID: String,
        outputDirectory: URL
    ) async throws -> SocialAnalysisSession

    /// Cancel in-progress analysis.
    func cancel()
}

/// Status events emitted by the pipeline for UI observation.
enum PipelineStatus: Sendable, Equatable {
    case idle
    case segmenting(progress: Double)
    case uploading(speakerKey: String, clipIndex: Int, totalClips: Int)
    case analyzing(speakerKey: String)
    case completed
    case failed(String)
    case cancelled
}

// MARK: - Social Analysis Pipeline

/// Orchestrates the full social analysis flow:
/// 1. Convert diarization segments to video segments
/// 2. Trim video into per-speaker clips
/// 3. Upload each clip to Interhuman
/// 4. Aggregate results into SocialAnalysisSession
final class SocialAnalysisPipeline: SocialAnalysisProvider, @unchecked Sendable {
    private let interhumanClient: any InterhumanClientProtocol
    private let segmentor: any VideoSegmentorProtocol
    private let lock = NSLock()
    private var _isCancelled = false

    private var isCancelled: Bool {
        get { lock.withLock { _isCancelled } }
        set { lock.withLock { _isCancelled = newValue } }
    }

    /// Minimum clip duration in seconds. Clips shorter than this are skipped.
    static let minimumClipDuration: TimeInterval = 3.0

    /// Maximum file size in bytes for direct upload (leave 2MB headroom from 32MB limit).
    static let directUploadLimitBytes: Int64 = 30 * 1024 * 1024

    init(interhumanClient: any InterhumanClientProtocol, segmentor: any VideoSegmentorProtocol) {
        self.interhumanClient = interhumanClient
        self.segmentor = segmentor
    }

    func analyze(
        videoURL: URL,
        diarizationExport: DiarizationExport,
        sessionID: String,
        outputDirectory: URL
    ) async throws -> SocialAnalysisSession {
        isCancelled = false
        let startDate = Date()
        let clipsDirectory = outputDirectory.appendingPathComponent("video")

        // Step 1: Convert diarization segments to video segments
        let videoSegments = Self.segmentsFromDiarization(diarizationExport)

        guard !videoSegments.isEmpty else {
            return SocialAnalysisSession(
                sessionID: sessionID,
                analyzedAt: startDate,
                videoSource: VideoSourceDescriptor(
                    type: .display, displayName: "Unknown",
                    resolution: nil, durationSeconds: diarizationExport.totalDuration,
                    fileSizeBytes: 0
                ),
                speakerAnalyses: [],
                conversationQuality: nil,
                totalClipsUploaded: 0,
                failedClips: 0,
                status: .completed
            )
        }

        // Step 2: Trim video into per-speaker clips
        let trimmedSegments = try await segmentor.segmentVideo(
            videoURL: videoURL,
            segments: videoSegments,
            outputDirectory: clipsDirectory,
            minimumDuration: Self.minimumClipDuration
        )

        guard !isCancelled else { return cancelledSession(sessionID: sessionID, startDate: startDate) }

        // Step 3: Upload each clip to Interhuman
        var speakerAnalyses: [SpeakerSocialAnalysis] = []
        var conversationQuality: ConversationQuality?
        var failedClips = 0

        for (index, segment) in trimmedSegments.enumerated() {
            guard !isCancelled else { return cancelledSession(sessionID: sessionID, startDate: startDate) }
            guard let clipURL = segment.clipURL else {
                failedClips += 1
                continue
            }

            do {
                let result = try await interhumanClient.analyze(
                    videoURL: clipURL,
                    includeConversationQuality: index == 0
                )

                if conversationQuality == nil, let quality = result.conversationQuality {
                    conversationQuality = quality
                }

                let analysis = SpeakerSocialAnalysis(
                    id: UUID(),
                    speakerKey: segment.speakerKey,
                    clipStartTime: segment.startTime,
                    clipEndTime: segment.endTime,
                    signals: result.signals,
                    engagementStates: result.engagementState,
                    uploadedAt: Date(),
                    interhumanCorrelationId: nil
                )
                speakerAnalyses.append(analysis)
            } catch {
                Log.socialAnalysis.error("Failed to analyze clip for \(segment.speakerKey): \(error, privacy: .public)")
                failedClips += 1
            }
        }

        // Step 4: Build result
        let status: AnalysisCompletionStatus = {
            if failedClips == trimmedSegments.count { return .failed }
            if failedClips > 0 { return .partial }
            return .completed
        }()

        let fileAttributes = try? FileManager.default.attributesOfItem(atPath: videoURL.path)
        let fileSize = fileAttributes?[.size] as? Int64 ?? 0

        return SocialAnalysisSession(
            sessionID: sessionID,
            analyzedAt: startDate,
            videoSource: VideoSourceDescriptor(
                type: .display, displayName: "Meeting Recording",
                resolution: nil, durationSeconds: diarizationExport.totalDuration,
                fileSizeBytes: fileSize
            ),
            speakerAnalyses: speakerAnalyses,
            conversationQuality: conversationQuality,
            totalClipsUploaded: trimmedSegments.count - failedClips,
            failedClips: failedClips,
            status: status
        )
    }

    func cancel() {
        isCancelled = true
    }

    // MARK: - Helpers

    /// Convert diarization export segments to video segments for trimming.
    static func segmentsFromDiarization(_ export: DiarizationExport) -> [SpeakerVideoSegment] {
        export.segments
            .filter { $0.duration >= minimumClipDuration }
            .map { segment in
                SpeakerVideoSegment(
                    speakerKey: segment.speakerKey,
                    startTime: segment.startTime,
                    endTime: segment.endTime
                )
            }
            .sorted { $0.startTime < $1.startTime }
    }

    private func cancelledSession(sessionID: String, startDate: Date) -> SocialAnalysisSession {
        SocialAnalysisSession(
            sessionID: sessionID,
            analyzedAt: startDate,
            videoSource: VideoSourceDescriptor(
                type: .display, displayName: "Cancelled",
                resolution: nil, durationSeconds: 0, fileSizeBytes: 0
            ),
            speakerAnalyses: [],
            conversationQuality: nil,
            totalClipsUploaded: 0,
            failedClips: 0,
            status: .cancelled
        )
    }
}
