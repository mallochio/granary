import Foundation

// MARK: - Signal Probability

/// Confidence level from the Interhuman API.
/// Note: The API returns probability as a string ("high", "medium", "low"), not a numeric value.
enum SignalProbability: String, Codable, Sendable, CaseIterable, Comparable {
    case high
    case medium
    case low
    
    private var sortOrder: Int {
        switch self {
        case .high: return 0
        case .medium: return 1
        case .low: return 2
        }
    }
    
    static func < (lhs: SignalProbability, rhs: SignalProbability) -> Bool {
        lhs.sortOrder < rhs.sortOrder
    }
}

// MARK: - Engagement Level

enum EngagementLevel: String, Codable, Sendable, CaseIterable {
    case engaged
    case disengaged
    case neutral
}

// MARK: - Interhuman Signal

/// A single social signal detected by the Interhuman API.
struct InterhumanSignal: Codable, Sendable, Identifiable, Equatable {
    let id: UUID
    let type: String          // e.g., "agreement", "confidence", "confusion", "frustration"
    let start: Double         // Seconds from clip start
    let end: Double           // Seconds from clip start
    let probability: SignalProbability
    let rationale: String

    init(id: UUID = UUID(), type: String, start: Double, end: Double, probability: SignalProbability, rationale: String) {
        self.id = id
        self.type = type
        self.start = start
        self.end = end
        self.probability = probability
        self.rationale = rationale
    }

    enum CodingKeys: String, CodingKey {
        case id, type, start, end, probability, rationale
    }

    init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        // id is not in the API response — generate on decode
        self.id = (try? container.decode(UUID.self, forKey: .id)) ?? UUID()
        self.type = try container.decode(String.self, forKey: .type)
        self.start = try container.decode(Double.self, forKey: .start)
        self.end = try container.decode(Double.self, forKey: .end)
        self.probability = try container.decode(SignalProbability.self, forKey: .probability)
        self.rationale = try container.decode(String.self, forKey: .rationale)
    }
}

// MARK: - Engagement State

/// A time-bounded engagement state from the Interhuman API.
struct EngagementState: Codable, Sendable, Equatable {
    let start: Double
    let end: Double
    let state: EngagementLevel
}

// MARK: - Quality Scores

/// Conversation quality dimension scores from the Interhuman API.
struct QualityScores: Codable, Sendable, Equatable {
    let qualityIndex: Int
    let clarity: Int
    let authority: Int
    let energy: Int
    let rapport: Int
    let learning: Int

    enum CodingKeys: String, CodingKey {
        case qualityIndex = "quality_index"
        case clarity, authority, energy, rapport, learning
    }
}

// MARK: - Quality Timeline Entry

struct QualityTimelineEntry: Codable, Sendable, Equatable {
    let start: Double
    let end: Double
    let values: QualityScores
}

// MARK: - Conversation Quality

struct ConversationQuality: Codable, Sendable, Equatable {
    let overall: QualityScores
    let timeline: [QualityTimelineEntry]?
}

// MARK: - Interhuman Analysis Result

/// The complete response from the Interhuman upload/analyze endpoint.
struct InterhumanAnalysisResult: Codable, Sendable, Equatable {
    let signals: [InterhumanSignal]
    let engagementState: [EngagementState]
    let conversationQuality: ConversationQuality?

    enum CodingKeys: String, CodingKey {
        case signals
        case engagementState = "engagement_state"
        case conversationQuality = "conversation_quality"
    }
}

// MARK: - Speaker Social Analysis

/// Analysis results for a single speaker's video clip.
struct SpeakerSocialAnalysis: Codable, Sendable, Identifiable {
    let id: UUID
    let speakerKey: String          // Maps to Speaker.storageKey (e.g., "remote_1")
    let clipStartTime: TimeInterval // Absolute meeting time when clip starts
    let clipEndTime: TimeInterval   // Absolute meeting time when clip ends
    let signals: [InterhumanSignal]
    let engagementStates: [EngagementState]
    let uploadedAt: Date
    let interhumanCorrelationId: String?
}

// MARK: - Annotated Signal

/// A social signal annotated with the speaker who exhibited it and absolute meeting timestamps.
struct AnnotatedSignal: Codable, Sendable, Identifiable {
    let id: UUID
    let speakerKey: String
    let type: String
    let startTime: TimeInterval  // Absolute meeting time
    let endTime: TimeInterval    // Absolute meeting time
    let probability: SignalProbability
    let rationale: String
}

// MARK: - Video Source Descriptor

struct VideoSourceDescriptor: Codable, Sendable, Equatable {
    enum SourceType: String, Codable, Sendable {
        case display
        case window
        case webcam
    }
    let type: SourceType
    let displayName: String
    let resolution: String?
    let durationSeconds: TimeInterval
    let fileSizeBytes: Int64
}

// MARK: - Analysis Completion Status

enum AnalysisCompletionStatus: String, Codable, Sendable {
    case completed
    case partial       // Some clips failed
    case failed        // All clips failed
    case cancelled
}

// MARK: - Social Analysis Session

/// Complete social analysis results for a meeting session.
struct SocialAnalysisSession: Codable, Sendable {
    let sessionID: String
    let analyzedAt: Date
    let videoSource: VideoSourceDescriptor
    let speakerAnalyses: [SpeakerSocialAnalysis]
    let conversationQuality: ConversationQuality?
    let totalClipsUploaded: Int
    let failedClips: Int
    let status: AnalysisCompletionStatus

    /// All signals across all speakers, sorted by absolute start time.
    var allSignals: [AnnotatedSignal] {
        speakerAnalyses.flatMap { analysis in
            analysis.signals.map { signal in
                AnnotatedSignal(
                    id: signal.id,
                    speakerKey: analysis.speakerKey,
                    type: signal.type,
                    startTime: analysis.clipStartTime + signal.start,
                    endTime: analysis.clipStartTime + signal.end,
                    probability: signal.probability,
                    rationale: signal.rationale
                )
            }
        }
        .sorted { $0.startTime < $1.startTime }
    }
}
