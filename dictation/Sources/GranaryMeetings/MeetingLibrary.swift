public import Foundation

/// `meeting.json`: what Granary knows about one meeting. The fields the
/// TypeScript wrote that the app uses; any others are left alone.
public struct MeetingRecord: Sendable, Equatable, Codable, Identifiable {
  public struct Failure: Sendable, Equatable, Codable {
    public let message: String
    public let stage: String
  }

  struct LegacySpeaker: Sendable, Equatable, Codable {
    let id: String
    let label: String
    let source: String?
  }

  public var id: String
  public var title: String
  /// "imported", "processing", "processed" or "failed".
  public var status: String
  public var createdAt: String?
  public var updatedAt: String?
  public var durationMs: Int?
  public var attendees: [String]?
  /// The recording or file the transcript came from.
  public var sourceMediaPath: String?
  public var lastError: Failure?
  var speakers: [LegacySpeaker]?

  public init(
    id: String, title: String, status: String, createdAt: String?, attendees: [String]? = nil,
    sourceMediaPath: String? = nil
  ) {
    self.id = id
    self.title = title
    self.status = status
    self.createdAt = createdAt
    self.updatedAt = createdAt
    self.attendees = attendees
    self.sourceMediaPath = sourceMediaPath
  }
}

/// One meeting folder: `meeting.json`, and under `analysis/` the diarized
/// transcript (`transcript.normalized.json`), the notes (`notes.md`) and their
/// sections (`notes.structured.json`) — the layout Granary's TypeScript wrote
/// under `~/.granary/meetings`, which the app keeps for its own meetings.
public struct Meeting: Sendable, Equatable, Identifiable {
  public var record: MeetingRecord
  public let folder: URL
  /// From `~/.granary`: read, never written, moved or deleted.
  public let isReadOnly: Bool

  public var id: String { record.id }
  var analysis: URL { folder.appending(path: "analysis") }
  var transcriptURL: URL { analysis.appending(path: "transcript.normalized.json") }
  var notesURL: URL { analysis.appending(path: "notes.md") }
  var structuredNotesURL: URL { analysis.appending(path: "notes.structured.json") }
}

/// Every meeting Granary has: the app's own, which it writes, then the ones
/// the TypeScript CLI left in `~/.granary/meetings`, which it only reads.
/// Nothing here writes outside `writableRoot`.
public struct MeetingLibrary: Sendable {
  public let writableRoot: URL
  public let readOnlyRoots: [URL]

  public init(writableRoot: URL, readOnlyRoots: [URL]) {
    self.writableRoot = writableRoot
    self.readOnlyRoots = readOnlyRoots
  }

  /// The app's library in Application Support, reading `~/.granary/meetings`.
  public static func standard(home: URL = FileManager.default.homeDirectoryForCurrentUser) -> Self {
    let support =
      (try? FileManager.default.url(
        for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
      ?? home.appending(path: "Library/Application Support")
    let legacyHome =
      ProcessInfo.processInfo.environment["GRANARY_HOME"].map { URL(filePath: $0) } ?? home.appending(path: ".granary")
    return Self(
      writableRoot: support.appending(path: "Granary/meetings"),
      readOnlyRoots: [legacyHome.appending(path: "meetings")]
    )
  }

  /// The index database, beside the app's meetings (never `~/.granary/memory.db`).
  public var indexPath: String {
    writableRoot.deletingLastPathComponent().appending(path: "memory.db").path(percentEncoded: false)
  }

  /// Every meeting with a readable `meeting.json`, newest first. An id in both
  /// places is the app's copy.
  public func meetings() -> [Meeting] {
    var seen: Set<String> = []
    var meetings: [Meeting] = []
    for (root, readOnly) in [(writableRoot, false)] + readOnlyRoots.map({ ($0, true) }) {
      let folders = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
      for folder in folders {
        guard let data = try? Data(contentsOf: folder.appending(path: "meeting.json")),
          let record = try? JSONDecoder().decode(MeetingRecord.self, from: data),
          seen.insert(record.id).inserted
        else {
          continue
        }
        meetings.append(Meeting(record: record, folder: folder, isReadOnly: readOnly))
      }
    }
    return meetings.sorted { ($0.record.createdAt ?? "") > ($1.record.createdAt ?? "") }
  }

  public func transcript(of meeting: Meeting) -> DiarizedTranscript? {
    displayTranscript(of: meeting, overrides: (try? speakerNames()[meeting.id]) ?? [:])
  }

  func displayTranscript(of meeting: Meeting, overrides: [String: String]) -> DiarizedTranscript? {
    guard let data = try? Data(contentsOf: meeting.transcriptURL),
      var transcript = try? JSONDecoder().decode(DiarizedTranscript.self, from: data)
    else {
      return nil
    }
    var labels = transcript.speakerLabels
    // The old CLI also stored names on meeting.json. A user correction there
    // takes precedence over diarization; otherwise keep the transcript label.
    for speaker in meeting.record.speakers ?? [] where speaker.source == "user" || labels[speaker.id] == nil {
      labels[speaker.id] = speaker.label
    }
    var ids = transcript.speakers.map(\.id)
    var seen = Set(ids)
    ids += transcript.segments.map(\.speakerId).filter { seen.insert($0).inserted }
    transcript.speakers = ids.map { .init(id: $0, label: overrides[$0] ?? labels[$0] ?? $0) }
    return transcript
  }

  public func notes(of meeting: Meeting) -> String? {
    try? String(contentsOf: meeting.notesURL, encoding: .utf8)
  }

  /// A new meeting folder under `writableRoot`.
  public func create(_ record: MeetingRecord) throws -> Meeting {
    let folder = writableRoot.appending(path: record.id)
    let meeting = Meeting(record: record, folder: folder, isReadOnly: false)
    try FileManager.default.createDirectory(at: meeting.analysis, withIntermediateDirectories: true)
    try write(meeting.record, of: meeting)
    return meeting
  }

  public func write(_ record: MeetingRecord, of meeting: Meeting) throws {
    try writable(meeting)
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
    try encoder.encode(record).write(to: meeting.folder.appending(path: "meeting.json"), options: .atomic)
  }

  public func write(_ transcript: DiarizedTranscript, of meeting: Meeting) throws {
    try writable(meeting)
    try JSONEncoder().encode(transcript).write(to: meeting.transcriptURL, options: .atomic)
  }

  public func write(notes: String, of meeting: Meeting) throws {
    try writable(meeting)
    try Data(notes.utf8).write(to: meeting.notesURL, options: .atomic)
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
    try encoder.encode(MeetingNotes.sections(of: notes)).write(to: meeting.structuredNotesURL, options: .atomic)
  }

  public struct ReadOnlyMeeting: Error, Equatable {
    public let folder: URL
  }

  /// Refuses any write to a folder outside `writableRoot`, such as `~/.granary`.
  private func writable(_ meeting: Meeting) throws {
    // Compared by resolved components: on macOS the temporary folder under
    // /var is /private/var, and a URL may or may not end in a slash.
    let root = writableRoot.resolvingSymlinksInPath().standardizedFileURL.pathComponents
    let folder = meeting.folder.resolvingSymlinksInPath().standardizedFileURL.pathComponents
    guard !meeting.isReadOnly, folder.count > root.count, folder.starts(with: root) else {
      throw ReadOnlyMeeting(folder: meeting.folder)
    }
  }
}
