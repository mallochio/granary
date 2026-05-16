import Foundation
@preconcurrency import AVFoundation

// MARK: - Speaker Video Segment

/// A video segment associated with a speaker, ready for trimming or already trimmed.
struct SpeakerVideoSegment: Codable, Sendable, Identifiable {
    let id: UUID
    let speakerKey: String
    let startTime: TimeInterval  // Absolute meeting time
    let endTime: TimeInterval
    var clipURL: URL?            // Set after trimming

    var duration: TimeInterval { endTime - startTime }

    init(id: UUID = UUID(), speakerKey: String, startTime: TimeInterval, endTime: TimeInterval, clipURL: URL? = nil) {
        self.id = id
        self.speakerKey = speakerKey
        self.startTime = startTime
        self.endTime = endTime
        self.clipURL = clipURL
    }
}

// MARK: - Video Segmentor Protocol

protocol VideoSegmentorProtocol: Sendable {
    /// Given a full video and diarization segments, produce trimmed per-speaker clips.
    func segmentVideo(
        videoURL: URL,
        segments: [SpeakerVideoSegment],
        outputDirectory: URL,
        minimumDuration: TimeInterval
    ) async throws -> [SpeakerVideoSegment]
}

// MARK: - Video Segmentor

/// Trims a full meeting video into per-speaker clips based on diarization segments.
actor VideoSegmentor: VideoSegmentorProtocol {

    enum VideoSegmentorError: Error, LocalizedError {
        case exportFailed(String)
        case sourceNotReadable
        case outputDirectoryNotWritable

        var errorDescription: String? {
            switch self {
            case .exportFailed(let msg): return "Video export failed: \(msg)"
            case .sourceNotReadable: return "Source video file is not readable."
            case .outputDirectoryNotWritable: return "Output directory is not writable."
            }
        }
    }

    func segmentVideo(
        videoURL: URL,
        segments: [SpeakerVideoSegment],
        outputDirectory: URL,
        minimumDuration: TimeInterval = 3.0
    ) async throws -> [SpeakerVideoSegment] {
        // Validate source
        let asset = AVURLAsset(url: videoURL)
        guard try await asset.load(.isReadable) else {
            throw VideoSegmentorError.sourceNotReadable
        }

        // Create output directory
        try FileManager.default.createDirectory(at: outputDirectory, withIntermediateDirectories: true)

        // Filter segments by minimum duration
        let eligibleSegments = segments.filter { $0.duration >= minimumDuration }

        var results: [SpeakerVideoSegment] = []
        for (index, segment) in eligibleSegments.enumerated() {
            let outputURL = outputDirectory.appendingPathComponent(
                "clip_\(segment.speakerKey)_\(String(format: "%04d", index)).mp4"
            )
            do {
                try await trimVideo(
                    sourceURL: videoURL,
                    startTime: segment.startTime,
                    endTime: segment.endTime,
                    outputURL: outputURL
                )
                var trimmed = segment
                trimmed.clipURL = outputURL
                results.append(trimmed)
            } catch {
                // Log but continue — partial results are acceptable
                Log.video.error("Failed to trim clip for \(segment.speakerKey): \(error, privacy: .public)")
            }
        }
        return results
    }

    private func trimVideo(sourceURL: URL, startTime: TimeInterval, endTime: TimeInterval, outputURL: URL) async throws {
        let asset = AVURLAsset(url: sourceURL)
        guard let exporter = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetHighestQuality) else {
            throw VideoSegmentorError.exportFailed("Could not create export session")
        }

        exporter.outputURL = outputURL
        exporter.outputFileType = .mp4
        exporter.timeRange = CMTimeRange(
            start: CMTime(seconds: startTime, preferredTimescale: 600),
            end: CMTime(seconds: endTime, preferredTimescale: 600)
        )

        await exporter.export()

        switch exporter.status {
        case .completed:
            return
        case .failed:
            throw VideoSegmentorError.exportFailed(exporter.error?.localizedDescription ?? "Unknown error")
        case .cancelled:
            throw VideoSegmentorError.exportFailed("Export cancelled")
        default:
            throw VideoSegmentorError.exportFailed("Unexpected status: \(exporter.status.rawValue)")
        }
    }
}


