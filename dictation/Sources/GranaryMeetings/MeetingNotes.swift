import Foundation

/// Meeting notes: the prompt the notes model gets, the JSON shape it is asked
/// for, and the Markdown and sections that come back. Ports of Granary's
/// TypeScript `generate-notes.ts` and `structured-notes.ts`, with PR #18's
/// structured output (`jsonSchema`) and its Markdown fallback.
public enum MeetingNotes {
  public enum SectionKind: String, Sendable, Codable {
    case summary
    case decisions
    case actionItems = "action_items"
    case risks
    case relevantPastContext = "relevant_past_context"
    case openQuestions = "open_questions"
  }

  public struct Section: Sendable, Equatable, Codable {
    public let kind: SectionKind
    public let title: String
    public let content: String
    /// The `[MM:SS]` timestamps the section cites.
    public let citations: [String]
  }

  static let sectionKinds: [(heading: String, kind: SectionKind)] = [
    ("summary", .summary),
    ("decisions", .decisions),
    ("action items", .actionItems),
    ("risks", .risks),
    ("risks & blockers", .risks),
    ("relevant past context", .relevantPastContext),
    ("open questions", .openQuestions),
  ]

  /// The JSON schema requested from models with structured outputs, as
  /// `response_format: {type: "json_schema", json_schema: {name, strict, schema}}`
  /// (https://docs.mistral.ai/capabilities/structured-output/custom_structured_output/).
  public static let jsonSchemaName = "meeting_notes"
  public static let jsonSchema: [String: any Sendable] = [
    "type": "object",
    "properties": [
      "sections": [
        "type": "array",
        "description": "Note sections in order, using the section headings the prompt asks for.",
        "items": [
          "type": "object",
          "properties": [
            "heading": [
              "type": "string", "description": "Section heading without leading #, such as Summary or Action Items.",
            ],
            "body": ["type": "string", "description": "Section content in Markdown, including citations."],
          ] as [String: any Sendable],
          "required": ["heading", "body"],
          "additionalProperties": false,
        ] as [String: any Sendable],
      ] as [String: any Sendable]
    ] as [String: any Sendable],
    "required": ["sections"],
    "additionalProperties": false,
  ]

  /// The notes prompt: the transcript with `[MM:SS]` times and speaker labels,
  /// and passages from past meetings found by searching for this one.
  public static func prompt(title: String, transcript: DiarizedTranscript, pastContext: [MemoryHit]) -> String {
    let labels = Dictionary(transcript.speakers.map { ($0.id, $0.label) }, uniquingKeysWith: { first, _ in first })
    let lines = transcript.segments.map { "[\(mmss($0.startMs))] \(labels[$0.speakerId] ?? $0.speakerId): \($0.text)" }
    let memory = pastContext.map {
      "[Past Context: \($0.meetingTitle ?? $0.document.meetingID) / \($0.document.kind.rawValue)] \($0.document.content)"
    }
    return """
      You are Granary, a local-first meeting intelligence assistant. Produce Granola-like notes, but richer: combine what was said from the Mistral diarized transcript with relevant past memory.

      Meeting: \(title)

      Source hierarchy:
      - Transcript text is the factual source of truth for what participants said.
      - Past context can connect decisions and recurring themes across meetings, but must not override the current meeting.

      Create concise, structured executive meeting notes grouped strictly by the following sections:
      - Summary
      - Decisions
      - Action Items
      - Risks & Blockers
      - Relevant Past Context
      - Open Questions

      Rules:
      1. Cite timestamps (e.g. [00:15]) for any claim derived from the current meeting.
      2. Integrate any relevant past context to connect current decisions to past ones.
      3. Write in a crisp chief-of-staff style: specific, skimmable, and useful for someone who missed the meeting.
      4. Prefer named speakers when labels are available; otherwise use speaker ids consistently.
      5. Speaker labels may come from diarization defaults or user corrections; do not infer real names unless provided in the transcript metadata.

      Mistral Transcript:
      \(lines.joined(separator: "\n"))

      Relevant Past Context:
      \(memory.isEmpty ? "None found." : memory.joined(separator: "\n"))

      """
  }

  /// What the notes stage searches past meetings for: the title and the first
  /// three things said.
  public static func pastContextQuery(title: String, transcript: DiarizedTranscript) -> String {
    ([title] + transcript.segments.prefix(3).map(\.text)).joined(separator: " ")
  }

  /// A completion as Markdown: JSON in the schema's shape becomes one
  /// `## heading` per section; anything else is the Markdown it already is.
  public static func markdown(fromCompletion text: String) -> String {
    struct Reply: Decodable {
      struct Section: Decodable {
        let heading: String
        let body: String
      }
      let sections: [Section]
    }
    guard let reply = try? JSONDecoder().decode(Reply.self, from: Data(text.utf8)), !reply.sections.isEmpty else {
      return text
    }
    return
      reply.sections.map { section in
        let heading = section.heading.drop { $0 == "#" }.trimmingCharacters(in: .whitespaces)
        return "## \(heading)\n\n\(section.body.trimmingCharacters(in: .whitespacesAndNewlines))"
      }
      .joined(separator: "\n\n") + "\n"
  }

  /// The known sections of Markdown notes, in order, with their citations.
  /// Headings of any level; unknown headings end a section and are skipped.
  public static func sections(of markdown: String) -> [Section] {
    var sections: [Section] = []
    var current: (title: String, kind: SectionKind, lines: [String])?
    func close() {
      guard let open = current else {
        return
      }
      let content = open.lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
      sections.append(Section(kind: open.kind, title: open.title, content: content, citations: citations(in: content)))
    }
    for line in markdown.components(separatedBy: "\n") {
      if let title = heading(line) {
        close()
        current = sectionKinds.first { $0.heading == title.lowercased() }.map { (title, $0.kind, []) }
        continue
      }
      current?.lines.append(line)
    }
    close()
    return sections
  }

  /// `# Title` (any level, at least one space) as its trimmed title.
  static func heading(_ line: String) -> String? {
    let hashes = line.prefix { $0 == "#" }
    guard !hashes.isEmpty else {
      return nil
    }
    let rest = line.dropFirst(hashes.count)
    guard rest.first?.isWhitespace == true else {
      return nil
    }
    let title = rest.trimmingCharacters(in: .whitespaces)
    return title.isEmpty ? nil : title
  }

  /// Every `[NN:NN]` in `text`, ASCII digits only as in the TypeScript.
  static func citations(in text: String) -> [String] {
    text.matches(of: #/\[([0-9]{2}:[0-9]{2})\]/#).map { String($0.output.1) }
  }

  /// `MM:SS`, as the TypeScript's `formatMmSs`.
  public static func mmss(_ ms: Int) -> String {
    let seconds = ms / 1000
    func two(_ value: Int) -> String { value < 10 ? "0\(value)" : "\(value)" }
    return "\(two(seconds / 60)):\(two(seconds % 60))"
  }

  /// A meeting's passages for the memory index: each transcript segment, the
  /// whole notes, and each `##` notes section, kinded by its heading. A port of
  /// `extractMemoryDocuments`, with the same ids.
  public static func memoryDocuments(meetingID: String, transcript: DiarizedTranscript, notes: String?)
    -> [MemoryDocument]
  {
    let labels = transcript.speakerLabels
    var documents = transcript.segments.map { segment in
      let content = labels[segment.speakerId].map { "\($0): \(segment.text)" } ?? segment.text
      return MemoryDocument(
        id: "\(meetingID)-\(segment.id)",
        meetingID: meetingID,
        kind: .transcriptSegment,
        speakerID: segment.speakerId,
        startMs: segment.startMs,
        endMs: segment.endMs,
        content: content
      )
    }
    guard let notes, !notes.isEmpty else {
      return documents
    }
    documents.append(
      MemoryDocument(id: "\(meetingID)-notes", meetingID: meetingID, kind: .meetingSummary, content: notes))
    for (index, section) in splitSections(notes).enumerated() {
      var lines = section.components(separatedBy: "\n")
      let headingLine = lines.removeFirst().trimmingCharacters(in: .whitespaces)
      let content = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
      guard !content.isEmpty else {
        continue
      }
      let heading = headingLine.lowercased()
      let kind: MemoryKind =
        heading.contains("decision")
        ? .decision
        : heading.contains("action") ? .actionItem : heading.contains("question") ? .openQuestion : .noteSection
      documents.append(
        MemoryDocument(
          id: "\(meetingID)-note-section-\(index)", meetingID: meetingID, kind: kind,
          content: "\(headingLine): \(content)")
      )
    }
    return documents
  }

  /// `notes.split(/^##\s+/m).filter(Boolean)`: the text before the first `##`
  /// heading, then each heading's line and body without the `## `.
  static func splitSections(_ notes: String) -> [String] {
    var parts: [[String]] = [[]]
    for line in notes.components(separatedBy: "\n") {
      if line.hasPrefix("##"), line.dropFirst(2).first?.isWhitespace == true {
        parts.append([String(line.dropFirst(2).drop { $0.isWhitespace })])
      } else {
        parts[parts.count - 1].append(line)
      }
    }
    return parts.map { $0.joined(separator: "\n") }.filter { !$0.isEmpty }
  }
}
