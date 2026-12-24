public import Foundation

extension MeetingLibrary {
  public enum ExportError: LocalizedError {
    case protectedDestination
    case missingNotes
    case missingStructuredNotes
    case missingTranscript

    public var errorDescription: String? {
      switch self {
      case .protectedDestination: "Choose a location outside the Granary libraries."
      case .missingNotes: "This meeting has no notes to export."
      case .missingStructuredNotes: "This meeting has no structured notes. Export its notes as Markdown instead."
      case .missingTranscript: "This meeting has no transcript to export."
      }
    }
  }

  public func hasStructuredNotes(for meeting: Meeting) -> Bool {
    FileManager.default.fileExists(atPath: meeting.structuredNotesURL.path(percentEncoded: false))
  }

  public func export(_ meeting: Meeting, as format: MeetingExportFormat, to destination: URL) throws {
    try refuseLegacyDestination(destination)
    guard !Self.isInside(destination, root: writableRoot.deletingLastPathComponent()) else {
      throw ExportError.protectedDestination
    }
    let title = meeting.record.title
    if format == .transcript {
      guard let transcript = transcript(of: meeting), !transcript.segments.isEmpty else {
        throw ExportError.missingTranscript
      }
      let labels = transcript.speakerLabels
      let lines = transcript.segments.map {
        "[\(MeetingNotes.mmss($0.startMs))] \(labels[$0.speakerId] ?? $0.speakerId): \($0.text)"
      }
      try Data("# \(title)\n\n\(lines.joined(separator: "\n\n"))\n".utf8).write(to: destination, options: .atomic)
      return
    }

    let markdown = notes(of: meeting)
    let structured: ExportedMeetingNotes?
    do {
      let data = try Data(contentsOf: meeting.structuredNotesURL)
      let decoder = JSONDecoder()
      // The CLI wrote an object; the Swift library stores the sections separately from notes.md.
      structured =
        try (try? decoder.decode(ExportedMeetingNotes.self, from: data))
        ?? ExportedMeetingNotes(
          markdown: markdown ?? "", sections: decoder.decode([MeetingNotes.Section].self, from: data))
    } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
      structured = nil
    }
    if format == .json {
      guard let structured else {
        throw ExportError.missingStructuredNotes
      }
      let encoder = JSONEncoder()
      encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
      try encoder.encode(structured).write(to: destination, options: .atomic)
    } else {
      guard let notes = structured ?? markdown.map({ ExportedMeetingNotes(markdown: $0, sections: []) }) else {
        throw ExportError.missingNotes
      }
      try Data(notes.render(title: title, as: format, legacyFallback: structured == nil).utf8)
        .write(to: destination, options: .atomic)
    }
  }

  func refuseLegacyDestination(_ destination: URL) throws {
    // The app reads <legacy home>/meetings, but no part of that home is writable.
    let homes =
      readOnlyRoots.map { $0.lastPathComponent == "meetings" ? $0.deletingLastPathComponent() : $0 }
      + [FileManager.default.homeDirectoryForCurrentUser.appending(path: ".granary")]
    guard destination.isFileURL, !homes.contains(where: { Self.isInside(destination, root: $0) }) else {
      throw ExportError.protectedDestination
    }
  }

  private static func isInside(_ destination: URL, root: URL) -> Bool {
    // Resolve the parent separately: a new filename may not exist yet.
    let parent = destination.deletingLastPathComponent().resolvingSymlinksInPath()
    let paths = [
      destination, destination.resolvingSymlinksInPath(), parent.appending(path: destination.lastPathComponent),
    ]
    let roots = [root, root.resolvingSymlinksInPath()]
    func components(_ url: URL) -> [String] { url.standardizedFileURL.pathComponents.map { $0.lowercased() } }
    return roots.contains { base in paths.contains { components($0).starts(with: components(base)) } }
  }
}
