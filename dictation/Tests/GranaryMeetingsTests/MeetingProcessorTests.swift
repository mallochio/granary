import Foundation
import Synchronization
import Testing

@testable import GranaryMeetings

@Suite("MeetingNotes")
struct MeetingNotesTests {
  /// From `structured-notes.test.ts`.
  @Test("extracts known markdown sections and timestamp citations")
  func sections() {
    let sections = MeetingNotes.sections(
      of: "# Summary\nWe aligned on launch [00:12].\n\n# Decisions\nShip dashboard [01:05].\n\n# Action Items\nSid follows up [02:00].")

    #expect(sections.map(\.kind) == [.summary, .decisions, .actionItems])
    #expect(sections[0].content.contains("aligned"))
    #expect(sections[0].citations == ["00:12"])
    #expect(sections[1].citations == ["01:05"])
  }

  @Test("skips unknown headings and keeps Risks & Blockers")
  func unknownHeadings() {
    let sections = MeetingNotes.sections(of: "## Agenda\nNothing\n## Risks & Blockers\nVendor late [10:00]")

    #expect(sections.map(\.kind) == [.risks])
    #expect(sections[0].citations == ["10:00"])
  }

  @Test("splits notes into passages kinded by heading, as the TypeScript indexed them")
  func memoryDocuments() {
    let transcript = DiarizedTranscript(
      speakers: [.init(id: "speaker_a", label: "Speaker 1")],
      segments: [.init(id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Ship Friday")]
    )
    let documents = MeetingNotes.memoryDocuments(
      meetingID: "m1", transcript: transcript, notes: "## Decisions\nShip Friday\n## Action Items\n- Sid ships\n## Empty\n")

    #expect(documents.map(\.id) == ["m1-t1", "m1-notes", "m1-note-section-0", "m1-note-section-1"])
    #expect(documents.map(\.kind) == [.transcriptSegment, .meetingSummary, .decision, .actionItem])
    #expect(documents[2].content == "Decisions: Ship Friday")
  }
}

@Suite("MeetingProcessor")
struct MeetingProcessorTests {
  private static let transcript = DiarizedTranscript(
    speakers: [.init(id: "speaker_a", label: "Speaker A")],
    segments: [.init(id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Ship Friday")]
  )

  private static func library() -> MeetingLibrary {
    let root = FileManager.default.temporaryDirectory.appending(path: "granary-\(UUID().uuidString)")
    return MeetingLibrary(writableRoot: root.appending(path: "app/meetings"), readOnlyRoots: [root.appending(path: "legacy/meetings")])
  }

  /// From PR #18's `process-meeting.test.ts`.
  @Test("renders schema-shaped JSON notes as Markdown and retries without the schema when it is rejected")
  func structuredNotes() async throws {
    let library = Self.library()
    defer { try? FileManager.default.removeItem(at: library.writableRoot.deletingLastPathComponent().deletingLastPathComponent()) }
    let schemas = Mutex<[String?]>([])
    let json = MeetingProcessor(library: library, index: try MemoryIndex(path: ":memory:")) { _, schema in
      schemas.withLock { $0.append(schema == nil ? nil : MeetingNotes.jsonSchemaName) }
      return ###"{"sections":[{"heading":"Summary","body":"We agreed to ship [00:01]."},{"heading":"## Action Items","body":"- Speaker A ships Friday"}]}"###
    }

    let meeting = try await json.process(transcript: Self.transcript, title: "Planning", id: "json")

    #expect(schemas.withLock { $0 } == ["meeting_notes"])
    #expect(library.notes(of: meeting) == "## Summary\n\nWe agreed to ship [00:01].\n\n## Action Items\n\n- Speaker A ships Friday\n")
    let structured = try JSONDecoder().decode([MeetingNotes.Section].self, from: Data(contentsOf: meeting.structuredNotesURL))
    #expect(structured.map(\.kind) == [.summary, .actionItems])
    #expect(meeting.record.status == "processed")

    let calls = Mutex<[Bool]>([])
    let fallback = MeetingProcessor(library: library, index: try MemoryIndex(path: ":memory:")) { _, schema in
      calls.withLock { $0.append(schema != nil) }
      if schema != nil { throw URLError(.badServerResponse) }
      return "# Decisions\nShip Friday"
    }

    let plain = try await fallback.process(transcript: Self.transcript, title: "Planning", id: "fallback")

    #expect(calls.withLock { $0 } == [true, false])
    #expect(library.notes(of: plain) == "# Decisions\nShip Friday")
  }

  @Test("records a failed meeting with its reason, keeping the transcript searchable")
  func failedNotes() async throws {
    let library = Self.library()
    let index = try MemoryIndex(path: ":memory:")
    let processor = MeetingProcessor(library: library, index: index) { _, _ in throw URLError(.notConnectedToInternet) }

    let meeting = try await processor.process(transcript: Self.transcript, title: "Planning", id: "m1")

    #expect(meeting.record.status == "failed")
    #expect(meeting.record.lastError?.stage == "generating_notes")
    #expect(try await index.search("friday").map(\.document.meetingID) == ["m1"])
    #expect(library.meetings().map(\.record.status) == ["failed"])
  }

  @Test("indexes ~/.granary meetings without changing a byte there, and refuses to write to them")
  func readOnlyLibrary() async throws {
    let library = Self.library()
    let legacy = try #require(library.readOnlyRoots.first).appending(path: "old-1")
    try FileManager.default.createDirectory(at: legacy.appending(path: "analysis"), withIntermediateDirectories: true)
    let files: [String: String] = [
      "meeting.json": #"{"id":"old-1","title":"Q3 Roadmap","status":"processed","createdAt":"2026-03-01T10:00:00.000Z","sourceMediaPath":"/x.wav","speakers":[],"media":{"kind":"audio"}}"#,
      "analysis/transcript.normalized.json":
        #"{"speakers":[{"id":"speaker_a","label":"Speaker 1","source":"diarization"}],"segments":[{"id":"t1","speakerId":"speaker_a","startMs":0,"endMs":900,"text":"We delayed the launch"}]}"#,
      "analysis/notes.md": "## Decisions\nLaunch moves to May [00:00]\n",
    ]
    for (path, text) in files {
      try Data(text.utf8).write(to: legacy.appending(path: path))
    }
    let before = try snapshot(legacy)
    let index = try MemoryIndex(path: ":memory:")
    let processor = MeetingProcessor(library: library, index: index) { _, _ in "" }

    #expect(try await processor.indexLibrary() == 1)
    #expect(try await processor.indexLibrary() == 0)

    #expect(try await index.search("delays").map(\.document.meetingID).contains("old-1"))
    let meeting = try #require(library.meetings().first)
    #expect(meeting.isReadOnly)
    #expect(library.notes(of: meeting) == "## Decisions\nLaunch moves to May [00:00]\n")
    #expect(throws: MeetingLibrary.ReadOnlyMeeting.self) { try library.write(notes: "x", of: meeting) }
    #expect(try snapshot(legacy) == before)
  }

  private func snapshot(_ folder: URL) throws -> [String: Data] {
    let paths = FileManager.default.enumerator(at: folder, includingPropertiesForKeys: nil)?.allObjects as? [URL] ?? []
    var contents: [String: Data] = [:]
    for url in paths where (try? url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true {
      contents[url.path()] = try Data(contentsOf: url)
    }
    return contents
  }
}
