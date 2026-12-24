import Foundation
import Testing

@testable import GranaryMeetings

@Suite("Meeting speaker names and exports")
struct MeetingEditingTests {
  // A space, as in Application Support, catches percent-encoded file paths.
  private let root = FileManager.default.temporaryDirectory.appending(path: "granary editing-\(UUID().uuidString)")

  private var library: MeetingLibrary {
    .init(writableRoot: root.appending(path: "app/meetings"), readOnlyRoots: [root.appending(path: "legacy/meetings")])
  }

  private func cleanUp() {
    try? FileManager.default.removeItem(at: root)
  }

  private func legacyMeeting() throws -> Meeting {
    let folder = root.appending(path: "legacy/meetings/legacy-1")
    try FileManager.default.createDirectory(at: folder.appending(path: "analysis"), withIntermediateDirectories: true)
    let record = """
      {"id":"legacy-1","title":"Roadmap: Q3","status":"processed",
      "speakers":[{"id":"speaker_a","label":"Avery","source":"user"}]}
      """
    let transcript = """
      {"speakers":[{"id":"speaker_a","label":"Speaker A"},{"id":"speaker_b","label":"Ren"}],"segments":[
      {"id":"t1","speakerId":"speaker_a","startMs":65000,"endMs":66000,"text":"Ask Avery before Friday."},
      {"id":"t2","speakerId":"speaker_b","startMs":67000,"endMs":68000,"text":"Sure."}]}
      """
    try Data(record.utf8).write(to: folder.appending(path: "meeting.json"))
    try Data(transcript.utf8).write(to: folder.appending(path: "analysis/transcript.normalized.json"))
    try Data("## Summary\nAvery took notes.\n".utf8).write(to: folder.appending(path: "analysis/notes.md"))
    let imported = library.meetings().first(where: \.isReadOnly)
    return try #require(imported)
  }

  private func exported(_ meeting: Meeting, _ format: MeetingExportFormat) throws -> Data {
    let destination = root.appending(path: UUID().uuidString)
    try library.export(meeting, as: format, to: destination)
    return try Data(contentsOf: destination)
  }

  @Test("round trips names by meeting and speaker ID, reindexes, and never changes legacy bytes or spoken words")
  func rename() async throws {
    defer { cleanUp() }
    let legacy = try legacyMeeting()
    let original = try #require(library.transcript(of: legacy))
    #expect(original.speakerLabels == ["speaker_a": "Avery", "speaker_b": "Ren"])
    let files = [legacy.folder.appending(path: "meeting.json"), legacy.transcriptURL, legacy.notesURL]
    let before = try files.map { try Data(contentsOf: $0) }

    let native = try library.create(.init(id: "native", title: "Native", status: "processed", createdAt: nil))
    try library.write(original, of: native)
    let index = try MemoryIndex(path: ":memory:")
    let processor = MeetingProcessor(library: library, index: index) { _, _ in "Unused" }
    #expect(try await processor.indexLibrary() == 2)

    try library.renameSpeaker("speaker_a", in: legacy, to: "  Mika  ")
    try await processor.reindex(legacy)
    let renamed = try #require(library.transcript(of: legacy))  // A fresh library value rereads from disk.
    #expect(renamed.speakerLabels == ["speaker_a": "Mika", "speaker_b": "Ren"])
    #expect(renamed.segments == original.segments)
    #expect(library.transcript(of: native)?.speakerLabels == original.speakerLabels)
    let hits = try await index.keywordSearch("Mika")
    #expect(hits.map(\.document.id) == ["legacy-1-t1"])
    #expect(hits.first?.document.speakerID == "speaker_a")

    try library.renameSpeaker("speaker_a", in: legacy, to: "Jo")
    // If the app quit after saving, reopening repairs the existing index.
    #expect(try await processor.indexLibrary() == 0)
    #expect(try await index.keywordSearch("Mika").isEmpty)
    #expect(try await index.keywordSearch("Jo").map(\.document.id) == ["legacy-1-t1"])
    let transcript = String(decoding: try exported(legacy, .transcript), as: UTF8.self)
    #expect(transcript == "# Roadmap: Q3\n\n[01:05] Jo: Ask Avery before Friday.\n\n[01:07] Ren: Sure.\n")

    try library.renameSpeaker("speaker_a", in: native, to: "Casey")
    #expect(library.transcript(of: native)?.speakerLabels["speaker_a"] == "Casey")
    #expect(library.transcript(of: legacy)?.speakerLabels["speaker_a"] == "Jo")
    #expect(try files.map { try Data(contentsOf: $0) } == before)
  }

  @Test("blank names and failed saves leave display names unchanged")
  func invalidRename() throws {
    defer { cleanUp() }
    let meeting = try legacyMeeting()
    #expect(throws: MeetingLibrary.SpeakerNameError.invalidName) {
      try library.renameSpeaker("speaker_a", in: meeting, to: " \n ")
    }
    // A file where Application Support's Granary directory should be makes saving impossible.
    try Data("blocked".utf8).write(to: root.appending(path: "app"))
    #expect(throws: (any Error).self) { try library.renameSpeaker("speaker_a", in: meeting, to: "Jo") }
    #expect(library.transcript(of: meeting)?.speakerLabels["speaker_a"] == "Avery")
  }

  @Test("opens the search index beside the meetings")
  func indexPath() throws {
    defer { cleanUp() }
    try FileManager.default.createDirectory(at: library.writableRoot, withIntermediateDirectories: true)
    _ = try MemoryIndex(path: library.indexPath)
    #expect(FileManager.default.fileExists(atPath: root.appending(path: "app/memory.db").path(percentEncoded: false)))
  }

  @Test("formats CLI structured notes and Swift section arrays as plain, Obsidian, Notion, and JSON")
  func structuredExports() throws {
    defer { cleanUp() }
    let meeting = try legacyMeeting()
    let structured =
      #"{"markdown":"Raw [00:12]","sections":[{"kind":"summary","title":"Summary","content":"Plan [00:12].","citations":["00:12"]}]}"#
    #expect(!library.hasStructuredNotes(for: meeting))
    try Data(structured.utf8).write(to: meeting.structuredNotesURL)
    #expect(library.hasStructuredNotes(for: meeting))
    #expect(
      String(decoding: try exported(meeting, .plain), as: UTF8.self) == "# Roadmap: Q3\n\n## Summary\nPlan [00:12].\n")
    let obsidian = """
      ---
      title: "Roadmap: Q3"
      tags:
        - granary/meeting
        - granary/summary
      ---
      # Roadmap: Q3

      ## Summary
      Plan [[granary/00:12|00:12]].

      #granary/meeting #granary/summary

      """
    #expect(String(decoding: try exported(meeting, .obsidian), as: UTF8.self) == obsidian)
    #expect(
      String(decoding: try exported(meeting, .notion), as: UTF8.self)
        == "# Roadmap: Q3\n\n> 💡 **Summary**\n> Plan [00:12].\n")
    let legacy = try JSONDecoder().decode(ExportedMeetingNotes.self, from: exported(meeting, .json))
    #expect(legacy.markdown == "Raw [00:12]")
    #expect(legacy.sections.first?.citations == ["00:12"])

    let native = try library.create(.init(id: "swift", title: "Native", status: "processed", createdAt: nil))
    let markdown = "## Decisions\nShip Friday [01:05].\n"
    try library.write(notes: markdown, of: native)
    let roundTrip = try JSONDecoder().decode(ExportedMeetingNotes.self, from: exported(native, .json))
    #expect(roundTrip.markdown == markdown)
    #expect(roundTrip.sections.map(\.kind) == [.decisions])
    #expect(roundTrip.sections.first?.content == "Ship Friday [01:05].")
  }

  @Test("Markdown-only legacy exports keep the source notes and reject writes anywhere inside the legacy home")
  func markdownAndProtectedDestination() throws {
    defer { cleanUp() }
    let meeting = try legacyMeeting()
    let plain = String(decoding: try exported(meeting, .plain), as: UTF8.self)
    #expect(plain == "# Roadmap: Q3\n\n## Summary\nAvery took notes.\n")
    #expect(
      String(decoding: try exported(meeting, .notion), as: UTF8.self).hasSuffix(
        "> **Notes**\n> ## Summary\n> Avery took notes."))
    #expect(
      String(decoding: try exported(meeting, .obsidian), as: UTF8.self).hasSuffix(
        "Avery took notes.\n\n#granary/meeting"))
    #expect(throws: MeetingLibrary.ExportError.missingStructuredNotes) { try exported(meeting, .json) }

    let home = root.appending(path: "legacy")
    let alias = root.appending(path: "alias")
    try FileManager.default.createSymbolicLink(at: alias, withDestinationURL: home)
    let destinations = [meeting.notesURL, home.appending(path: "new.md"), alias.appending(path: "new.md")]
    for destination in destinations {
      #expect(throws: MeetingLibrary.ExportError.protectedDestination) {
        try library.export(meeting, as: .plain, to: destination)
      }
    }
    #expect(library.notes(of: meeting) == "## Summary\nAvery took notes.\n")
    #expect(!FileManager.default.fileExists(atPath: home.appending(path: "new.md").path()))
  }
}
