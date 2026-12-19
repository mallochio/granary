public import Foundation

extension MeetingLibrary {
  public enum SpeakerNameError: LocalizedError {
    case invalidName
    case missingSpeaker

    public var errorDescription: String? {
      switch self {
      case .invalidName: "Enter a speaker name on one line."
      case .missingSpeaker: "This speaker is no longer in the transcript."
      }
    }
  }

  /// Save only the label. No transcript, notes or legacy files are changed.
  public func renameSpeaker(_ id: String, in meeting: Meeting, to name: String) throws {
    let name = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !name.isEmpty, name.rangeOfCharacter(from: .newlines) == nil else {
      throw SpeakerNameError.invalidName
    }
    var names = try speakerNames()
    guard displayTranscript(of: meeting, overrides: names[meeting.id] ?? [:])?.speakerLabels[id] != nil else {
      throw SpeakerNameError.missingSpeaker
    }
    names[meeting.id, default: [:]][id] = name
    let file = speakerNamesURL
    try refuseLegacyDestination(file)
    try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    try JSONEncoder().encode(names).write(to: file, options: .atomic)
  }

  func speakerNames() throws -> [String: [String: String]] {
    do {
      return try JSONDecoder().decode([String: [String: String]].self, from: Data(contentsOf: speakerNamesURL))
    } catch let error as CocoaError where error.code == .fileReadNoSuchFile {
      return [:]
    }
  }

  private var speakerNamesURL: URL {
    writableRoot.deletingLastPathComponent().appending(path: "speaker-names.json")
  }
}
