import Foundation

// MARK: - Exported Speaker Segment

/// A single speaker segment from the diarization timeline, exported for video segmentation.
struct ExportedSpeakerSegment: Codable, Sendable, Equatable, Identifiable {
    let id: UUID
    let speakerIndex: Int
    let speakerKey: String     // "remote_1", "you", "them", etc.
    let startTime: TimeInterval
    let endTime: TimeInterval
    let confidence: Float

    var duration: TimeInterval { endTime - startTime }

    init(id: UUID = UUID(), speakerIndex: Int, speakerKey: String, startTime: TimeInterval, endTime: TimeInterval, confidence: Float) {
        self.id = id
        self.speakerIndex = speakerIndex
        self.speakerKey = speakerKey
        self.startTime = startTime
        self.endTime = endTime
        self.confidence = confidence
    }
}

// MARK: - Diarization Export

/// Exported diarization timeline for a completed meeting session.
/// Stored as `diarization_export.json` in the session directory.
struct DiarizationExport: Codable, Sendable {
    let sessionID: String
    let exportedAt: Date
    let segments: [ExportedSpeakerSegment]
    let variant: String  // LS-EEND variant used (e.g., "DIHARD III")

    /// All segments for a given speaker, sorted by time.
    func segments(forSpeakerKey key: String) -> [ExportedSpeakerSegment] {
        segments
            .filter { $0.speakerKey == key }
            .sorted { $0.startTime < $1.startTime }
    }

    /// All unique speaker keys in this export.
    var speakerKeys: [String] {
        Array(Set(segments.map(\.speakerKey))).sorted()
    }

    /// Total speaking duration for each speaker.
    var speakerDurations: [String: TimeInterval] {
        var durations: [String: TimeInterval] = [:]
        for segment in segments {
            durations[segment.speakerKey, default: 0] += segment.duration
        }
        return durations
    }

    /// Total meeting duration (from earliest start to latest end).
    var totalDuration: TimeInterval {
        guard let minStart = segments.map(\.startTime).min(),
              let maxEnd = segments.map(\.endTime).max() else { return 0 }
        return maxEnd - minStart
    }
}
