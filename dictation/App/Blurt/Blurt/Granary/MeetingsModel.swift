import BlurtEngine
import Foundation
import GranaryEndpoint
import GranaryMeetings
import Observation

/// Granary's meetings in the app: every meeting (the app's and Sid's old
/// `~/.granary` ones, read only), search across them, notes for each new
/// transcript, and the calendar meeting under way, for Record or Skip.
/// Replaces the TypeScript daemon, pipeline and CLI.
@MainActor
@Observable
final class MeetingsModel {
  static let shared = MeetingsModel()
  static let windowID = "granary-meetings"

  struct CalendarPrompt: Equatable {
    let id: String
    let title: String
  }

  private(set) var meetings: [Meeting] = []
  /// Recordings whose notes are being written, by file path.
  private(set) var writingNotes: Set<String> = []
  private(set) var results: [MemoryHit] = []
  private(set) var setupError: String?
  private(set) var speakerIndexError: String?
  private var speakerNamesRevision = 0
  /// The calendar meeting under way that isn't recorded or skipped.
  private(set) var calendarPrompt: CalendarPrompt?
  var query = "" {
    didSet { scheduleSearch() }
  }

  @ObservationIgnored let library = MeetingLibrary.standard()
  @ObservationIgnored private var processor: MeetingProcessor?
  @ObservationIgnored private var searchTask: Task<Void, Never>?
  @ObservationIgnored private var calendarWatch: Task<Void, Never>?
  @ObservationIgnored private var skipped: Set<String> = []

  private init() {
    // One shared model (`shared`): the transcriber reports to it.
  }

  /// Opens the index and puts any meetings it lacks into it (Sid's old ones on
  /// first launch). Safe to call again.
  func start() {
    guard processor == nil, setupError == nil else {
      return
    }
    do {
      try FileManager.default.createDirectory(at: library.writableRoot, withIntermediateDirectories: true)
      let index = try MemoryIndex(path: library.indexPath)
      let client = EndpointNotesClient()
      let processor = MeetingProcessor(library: library, index: index) { prompt, schema in
        try await client.complete(prompt, jsonSchema: schema, schemaName: MeetingNotes.jsonSchemaName)
      }
      self.processor = processor
      reload()
      Task {
        _ = try? await processor.indexLibrary()
        reload()
      }
    } catch {
      setupError = "Granary couldn't open its meeting index: \(error.localizedDescription)"
    }
    watchCalendar()
  }

  func reload() {
    meetings = library.meetings()
  }

  func notes(of meeting: Meeting) -> String? { library.notes(of: meeting) }
  func transcript(of meeting: Meeting) -> DiarizedTranscript? {
    _ = speakerNamesRevision  // The view rereads the transcript after a label is saved.
    return library.transcript(of: meeting)
  }

  func renameSpeaker(_ id: String, in meeting: Meeting, to name: String) throws {
    try library.renameSpeaker(id, in: meeting, to: name)
    speakerNamesRevision += 1
    speakerIndexError = nil
    guard let processor else {
      speakerIndexError = "Name saved. Reopen Granary to refresh meeting search."
      return
    }
    Task {
      do {
        try await processor.reindex(meeting)
        scheduleSearch()
      } catch {
        speakerIndexError = "Name saved. Reopen Granary to refresh meeting search."
      }
    }
  }

  /// A transcript the endpoint just made: a new meeting, titled after the
  /// calendar event under way when it was recorded, or the same recording's
  /// meeting again.
  func transcribed(_ url: URL, _ transcript: DiarizedTranscript) {
    Task { await process(url, transcript) }
  }

  private func process(_ url: URL, _ transcript: DiarizedTranscript) async {
    start()
    guard let processor, !transcript.segments.isEmpty else {
      return
    }
    let path = url.path()
    writingNotes.insert(path)
    defer {
      writingNotes.remove(path)
      reload()
    }
    if let existing = meetings.first(where: { !$0.isReadOnly && $0.record.sourceMediaPath == path }) {
      _ = try? await processor.update(existing, transcript: transcript)
      return
    }
    let event = MeetingCalendar.meeting(at: MeetingCalendar.startDate(of: url))
    let title = event?.title.trimmedNonEmpty() ?? url.deletingPathExtension().lastPathComponent
    _ = try? await processor.process(
      transcript: transcript,
      title: title,
      attendees: event?.attendees ?? [],
      sourceMediaPath: path,
      date: MeetingCalendar.startDate(of: url)
    )
  }

  /// Writes a failed meeting's notes again.
  func retryNotes(_ meeting: Meeting) {
    guard let processor, let transcript = library.transcript(of: meeting), !meeting.isReadOnly else {
      return
    }
    let key = meeting.record.sourceMediaPath ?? meeting.id
    writingNotes.insert(key)
    Task {
      _ = try? await processor.writeNotes(for: meeting, transcript: transcript)
      writingNotes.remove(key)
      reload()
    }
  }

  private func scheduleSearch() {
    searchTask?.cancel()
    let query = query
    guard let processor, query.trimmedNonEmpty() != nil else {
      results = []
      return
    }
    searchTask = Task {
      try? await Task.sleep(for: .milliseconds(200))
      guard !Task.isCancelled else {
        return
      }
      let found = (try? await processor.index.search(query, limit: 20)) ?? []
      if !Task.isCancelled { results = found }
    }
  }

  // MARK: - Record or Skip

  /// Skip: no prompt for this calendar meeting again.
  func skipCalendarMeeting() {
    if let calendarPrompt { skipped.insert(calendarPrompt.id) }
    calendarPrompt = nil
  }

  /// Record: Blurt's recorder, as its Record button starts it.
  func recordCalendarMeeting(_ transcripts: TranscriptsModel) {
    if let calendarPrompt { skipped.insert(calendarPrompt.id) }
    calendarPrompt = nil
    transcripts.startRecording()
  }

  /// Every 30 seconds, the timed calendar meeting under way, while calendar
  /// access is allowed.
  private func watchCalendar() {
    guard calendarWatch == nil else {
      return
    }
    calendarWatch = Task { [weak self] in
      while !Task.isCancelled {
        guard let self else {
          return
        }
        let current = MeetingCalendar.eventUnderWay(at: .now)
        let prompt = current.flatMap { self.skipped.contains($0.id) ? nil : CalendarPrompt(id: $0.id, title: $0.title) }
        if prompt != self.calendarPrompt { self.calendarPrompt = prompt }
        try? await Task.sleep(for: .seconds(30))
      }
    }
  }
}
