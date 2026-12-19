public import Foundation

/// Asks the notes model for a completion: the prompt, and the JSON schema to
/// answer in when given. Throws when the model or endpoint refuses.
public typealias NotesCompletion =
  @Sendable (_ prompt: String, _ jsonSchema: [String: any Sendable]?) async throws -> String

/// Turns a meeting's diarized transcript into notes and search passages: the
/// TypeScript pipeline's notes and memory stages, after transcription
/// (`process-meeting.ts`).
public struct MeetingProcessor: Sendable {
  public let library: MeetingLibrary
  public let index: MemoryIndex
  public let complete: NotesCompletion

  public init(library: MeetingLibrary, index: MemoryIndex, complete: @escaping NotesCompletion) {
    self.library = library
    self.index = index
    self.complete = complete
  }

  /// A new meeting from a transcript: its folder, transcript, notes and index
  /// entries. The meeting is recorded as failed, with the reason, when notes
  /// can't be written; its transcript is kept and searchable either way.
  @discardableResult
  public func process(
    transcript: DiarizedTranscript,
    title: String,
    attendees: [String] = [],
    sourceMediaPath: String? = nil,
    id: String = UUID().uuidString.lowercased(),
    date: Date = .now
  ) async throws -> Meeting {
    var record = MeetingRecord(
      id: id, title: title, status: "processing", createdAt: date.ISO8601Format(), attendees: attendees,
      sourceMediaPath: sourceMediaPath)
    record.durationMs = transcript.segments.map(\.endMs).max()
    let meeting = try library.create(record)
    try library.write(transcript, of: meeting)
    try await index.upsertMeeting(id: id, title: title, status: "processing", durationMs: record.durationMs)
    try await index.upsert(MeetingNotes.memoryDocuments(meetingID: id, transcript: transcript, notes: nil))
    return try await writeNotes(for: meeting, transcript: transcript)
  }

  /// A new transcript for a meeting already in the app's library (the same
  /// recording transcribed again), then its notes.
  @discardableResult
  public func update(_ meeting: Meeting, transcript: DiarizedTranscript) async throws -> Meeting {
    try library.write(transcript, of: meeting)
    try await index.remove(meetingID: meeting.id)
    try await index.upsertMeeting(id: meeting.id, title: meeting.record.title, status: "processing")
    try await index.upsert(
      MeetingNotes.memoryDocuments(
        meetingID: meeting.id, transcript: library.transcript(of: meeting) ?? transcript, notes: nil))
    return try await writeNotes(for: meeting, transcript: transcript)
  }

  /// Notes for `meeting`, written with past context from the index. Models
  /// without structured outputs reject the schema, so a refusal is retried as
  /// plain Markdown (PR #18).
  @discardableResult
  public func writeNotes(for meeting: Meeting, transcript: DiarizedTranscript) async throws -> Meeting {
    var record = meeting.record
    do {
      let query = MeetingNotes.pastContextQuery(title: record.title, transcript: transcript)
      let past = try await index.search(query, limit: 5).filter { $0.document.meetingID != record.id }
      let prompt = MeetingNotes.prompt(
        title: record.title, transcript: library.transcript(of: meeting) ?? transcript, pastContext: past)
      let completion: String
      do {
        completion = try await complete(prompt, MeetingNotes.jsonSchema)
      } catch {
        completion = try await complete(prompt, nil)
      }
      let notes = MeetingNotes.markdown(fromCompletion: completion)
      try library.write(notes: notes, of: meeting)
      try await index.upsert(
        MeetingNotes.memoryDocuments(
          meetingID: record.id, transcript: library.transcript(of: meeting) ?? transcript, notes: notes))
      record.status = "processed"
      record.lastError = nil
    } catch {
      record.status = "failed"
      record.lastError = MeetingRecord.Failure(message: error.localizedDescription, stage: "generating_notes")
    }
    record.updatedAt = Date.now.ISO8601Format()
    try library.write(record, of: meeting)
    try await index.upsertMeeting(
      id: record.id, title: record.title, status: record.status, durationMs: record.durationMs)
    return Meeting(record: record, folder: meeting.folder, isReadOnly: false)
  }

  /// Puts every processed meeting in the library into the index that isn't
  /// there yet, and refreshes renamed meetings in case a previous save could
  /// not update the index. Reads only from the meeting library.
  public func indexLibrary() async throws -> Int {
    let known = try await index.meetingIDs()
    let renamed = (try? library.speakerNames()) ?? [:]
    var added = 0
    for meeting in library.meetings() where !known.contains(meeting.id) || renamed[meeting.id] != nil {
      guard meeting.record.status == "processed" || library.notes(of: meeting) != nil || renamed[meeting.id] != nil
      else {
        continue
      }
      if try await reindex(meeting), !known.contains(meeting.id) { added += 1 }
    }
    return added
  }

  @discardableResult
  public func reindex(_ meeting: Meeting) async throws -> Bool {
    let notes = library.notes(of: meeting)
    guard notes != nil || library.transcript(of: meeting) != nil else {
      return false
    }
    try await index.upsertMeeting(
      id: meeting.id, title: meeting.record.title, status: meeting.record.status, durationMs: meeting.record.durationMs)
    let transcript = library.transcript(of: meeting) ?? .init(speakers: [], segments: [])
    try await index.upsert(
      MeetingNotes.memoryDocuments(meetingID: meeting.id, transcript: transcript, notes: notes))
    return true
  }
}
