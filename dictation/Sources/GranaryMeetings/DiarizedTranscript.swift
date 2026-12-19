public import Foundation

/// A meeting transcript with its speakers told apart, as Mistral's diarized
/// `/audio/transcriptions` returns it (`diarize=true`, segment timestamps).
/// A port of Granary's TypeScript `mapMistralTranscriptionToSpeakerTranscript`,
/// with PR #18's labelling: speakers are numbered by first appearance, since
/// Voxtral 2 counted from `speaker_0` and Voxtral 3 counts from `speaker_1`
/// (https://docs.mistral.ai/studio/audio/speech-to-text/diarize-speakers).
public struct DiarizedTranscript: Sendable, Equatable, Codable {
  public struct Speaker: Sendable, Equatable, Codable, Identifiable {
    public let id: String
    public let label: String

    public init(id: String, label: String) {
      self.id = id
      self.label = label
    }
  }

  public struct Segment: Sendable, Equatable, Codable {
    public let id: String
    public let speakerId: String
    public let startMs: Int
    public let endMs: Int
    public let text: String

    public init(id: String, speakerId: String, startMs: Int, endMs: Int, text: String) {
      self.id = id
      self.speakerId = speakerId
      self.startMs = startMs
      self.endMs = endMs
      self.text = text
    }
  }

  public var speakers: [Speaker]
  public var segments: [Segment]

  public init(speakers: [Speaker], segments: [Segment]) {
    self.speakers = speakers
    self.segments = segments
  }

  /// The reply of an OpenAI-compatible `/audio/transcriptions`: `text`, and with
  /// diarization `segments` carrying `speaker_id`, `start` and `end` in seconds.
  public init(transcriptionReply data: Data) throws {
    self.init(reply: try JSONDecoder().decode(Reply.self, from: data))
  }

  init(reply: Reply) {
    let raw = reply.segments ?? []
    guard !raw.isEmpty else {
      let text = (reply.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !text.isEmpty else {
        self.init(speakers: [], segments: [])
        return
      }
      self.init(
        speakers: [Speaker(id: "speaker_a", label: "Speaker A")],
        segments: [Segment(id: "t_000000000_000000000", speakerId: "speaker_a", startMs: 0, endMs: 0, text: text)]
      )
      return
    }

    var idsByKey: [String: String] = [:]
    var keys: [String] = []
    func speakerID(_ raw: String) -> String {
      let key =
        raw.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        ? "unknown" : raw.trimmingCharacters(in: .whitespacesAndNewlines)
      if let existing = idsByKey[key] {
        return existing
      }
      // a to z, as the TypeScript named them; a 27th speaker gets a number.
      let id =
        keys.count < 26 ? "speaker_\(Character(UnicodeScalar(UInt8(97 + keys.count))))" : "speaker_\(keys.count)"
      idsByKey[key] = id
      keys.append(key)
      return id
    }

    var segments: [Segment] = []
    for (index, segment) in raw.enumerated() {
      let startMs = Self.milliseconds(segment.start ?? 0)
      let endMs = Self.milliseconds(segment.end ?? segment.start ?? 0)
      // Resolved before the empty-text filter, as the TypeScript did, so a
      // silent first segment still fixes its speaker's number.
      let speaker = speakerID(segment.speaker ?? "unknown")
      let text = (segment.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !text.isEmpty else {
        continue
      }
      segments.append(
        Segment(
          id: "t_\(Self.padded(startMs))_\(Self.padded(endMs))_\(index)",
          speakerId: speaker,
          startMs: startMs,
          endMs: max(endMs, startMs),
          text: text
        )
      )
    }
    let speakers = keys.enumerated().map { index, key in
      Speaker(id: idsByKey[key] ?? "", label: Self.label(for: key, index: index))
    }
    self.init(speakers: speakers, segments: segments)
  }

  /// One paragraph per turn, `Speaker 1: …`, when more than one speaker talked
  /// (the shape Blurt's transcript view parses into turns); otherwise the plain
  /// text. Consecutive segments by the same speaker join into one turn.
  public var labelledText: String {
    guard Set(segments.map(\.speakerId)).count > 1 else {
      return plainText
    }
    let labels = speakerLabels
    var turns: [(speaker: String, text: String)] = []
    for segment in segments {
      if let last = turns.last, last.speaker == segment.speakerId {
        turns[turns.count - 1].text += " " + segment.text
      } else {
        turns.append((segment.speakerId, segment.text))
      }
    }
    return turns.map { "\(labels[$0.speaker] ?? "Speaker ?"): \($0.text)" }.joined(separator: "\n\n")
  }

  public var speakerLabels: [String: String] {
    Dictionary(speakers.map { ($0.id, $0.label) }, uniquingKeysWith: { first, _ in first })
  }

  /// The words alone, in order.
  public var plainText: String {
    segments.map(\.text).joined(separator: " ")
  }

  /// Seconds, or milliseconds already when above 10 000 (some servers send them).
  static func milliseconds(_ value: Double) -> Int {
    value > 10_000 ? Int(value.rounded()) : Int((value * 1000).rounded())
  }

  static func padded(_ ms: Int) -> String {
    let digits = String(ms)
    return String(repeating: "0", count: max(0, 9 - digits.count)) + digits
  }

  /// Numbered speakers (`speaker_1`, `2`, …) by first appearance; any other
  /// name as given.
  static func label(for key: String, index: Int) -> String {
    var normalized = Substring(key)
    if normalized.lowercased().hasPrefix("speaker") {
      normalized = normalized.dropFirst("speaker".count)
      if normalized.first == "_" || normalized.first == "-" {
        normalized = normalized.dropFirst()
      }
    }
    let trimmed = normalized.trimmingCharacters(in: .whitespacesAndNewlines)
    if !trimmed.isEmpty, trimmed.allSatisfy(\.isASCIIDigit) {
      return "Speaker \(index + 1)"
    }
    return "Speaker \(key)"
  }

  struct Reply: Decodable {
    let text: String?
    let segments: [RawSegment]?
  }

  struct RawSegment: Decodable {
    let text: String?
    let start: Double?
    let end: Double?
    /// `speaker_id`, or `speaker`; a string or a number on the wire.
    let speaker: String?

    enum CodingKeys: String, CodingKey {
      case text, start, end, speaker
      case speakerID = "speaker_id"
    }

    init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)
      text = try container.decodeIfPresent(String.self, forKey: .text)
      start = try container.decodeIfPresent(Double.self, forKey: .start)
      end = try container.decodeIfPresent(Double.self, forKey: .end)
      speaker =
        Self.flexibleString(container, .speakerID) ?? Self.flexibleString(container, .speaker)
    }

    private static func flexibleString(_ container: KeyedDecodingContainer<CodingKeys>, _ key: CodingKeys) -> String? {
      if let text = try? container.decodeIfPresent(String.self, forKey: key) {
        return text
      }
      if let number = try? container.decodeIfPresent(Int.self, forKey: key) {
        return String(number)
      }
      return nil
    }
  }
}

extension Character {
  fileprivate var isASCIIDigit: Bool { isASCII && isNumber }
}
