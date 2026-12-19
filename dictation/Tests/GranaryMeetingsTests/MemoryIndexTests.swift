import Foundation
import Testing

@testable import GranaryMeetings

/// Ported from Granary's TypeScript `sqlite-memory-store.test.ts` and
/// `hybrid-search.test.ts`, with the same passages and expectations, so the
/// stemming ("delays" finds "delayed") and the BM25 normalisation are held to
/// the cases that proved them there.
@Suite("MemoryIndex")
struct MemoryIndexTests {
  private func document(_ id: String, _ meeting: String, _ content: String, kind: MemoryKind = .transcriptSegment)
    -> MemoryDocument
  {
    MemoryDocument(id: id, meetingID: meeting, kind: kind, content: content)
  }

  @Test("upserts and searches documents using FTS")
  func keyword() async throws {
    let index = try MemoryIndex(path: ":memory:")
    try await index.upsertMeeting(id: "m1", title: "Product Sync")
    try await index.upsert([
      document("d1", "m1", "We need to fix the onboarding flow.", kind: .actionItem),
      document("d2", "m1", "Discussed the new pricing model.", kind: .noteSection),
    ])

    let results = try await index.keywordSearch("onboarding flow")

    #expect(results.map(\.document.id) == ["d1"])
    #expect(results[0].document.kind == .actionItem)
    #expect(results[0].score > 0)
    #expect(results[0].meetingTitle == "Product Sync")
  }

  @Test("returns nothing for empty or punctuation-only queries")
  func emptyQueries() async throws {
    let index = try MemoryIndex(path: ":memory:")
    try await index.upsertMeeting(id: "m1", title: "Product Sync")
    try await index.upsert([document("d1", "m1", "We need to fix.", kind: .actionItem)])

    #expect(try await index.keywordSearch("   ").isEmpty)
    #expect(try await index.keywordSearch("?!@").isEmpty)
  }

  @Test("upgrades an unstemmed index from the previous schema so word forms match")
  func stemmingUpgrade() async throws {
    let path = FileManager.default.temporaryDirectory.appending(path: "memory-\(UUID().uuidString).db").path()
    defer { try? FileManager.default.removeItem(atPath: path) }
    let old = try MemoryIndex(path: path)
    try await old.execute(
      """
      DROP TABLE memory_fts;
      CREATE VIRTUAL TABLE memory_fts USING fts5(content, document_id UNINDEXED);
      INSERT INTO meetings VALUES ('m1', 'Roadmap', 'processed', NULL, 'x', 'x');
      INSERT INTO memory_documents VALUES ('d1', 'm1', 'transcript_segment', NULL, NULL, NULL,
        'We delayed the launch', '{"source":"old"}', 'x');
      INSERT INTO memory_fts (content, document_id) VALUES ('We delayed the launch', 'd1');
      """
    )
    #expect(try await old.keywordSearch("delays").isEmpty)

    let upgraded = try MemoryIndex(path: path)
    let results = try await upgraded.keywordSearch("delays")

    #expect(results.map(\.document.id) == ["d1"])
    #expect(results[0].meetingTitle == "Roadmap")
    // Opening the upgraded database again keeps one index row per passage.
    let reopened = try MemoryIndex(path: path)
    #expect(try await reopened.indexedPassageCount() == 1)
  }

  @Test("returns hybrid results ranked above keyword-only noise")
  func hybridRanking() async throws {
    let index = try MemoryIndex(path: ":memory:")
    try await index.upsertMeeting(id: "m1", title: "Roadmap")
    try await index.upsert([document("m1-t1", "m1", "We delayed the Q3 roadmap launch")])
    try await index.upsertMeeting(id: "m2", title: "Facilities")
    try await index.upsert([document("m2-t1", "m2", "Coffee machine maintenance schedule")])

    let results = try await index.search("Q3 roadmap delay", limit: 3)

    #expect(results.first?.document.meetingID == "m1")
  }

  @Test("keeps keyword scores on the cosine scale so MMR can drop duplicates")
  func normalisedScores() async throws {
    let index = try MemoryIndex(path: ":memory:")
    try await index.upsertMeeting(id: "m1", title: "Planning")
    var passages = [
      ("dup-1", "Vendor budget review moved to March"),
      ("dup-2", "Vendor budget review moved to March"),
      ("distinct", "Vendor budget review for the hiring plan next quarter"),
    ]
    passages += (0..<12).map { ("filler-\($0)", "Coffee machine note \($0)") }
    try await index.upsert(passages.map { document($0.0, "m1", $0.1) })

    let results = try await index.search("vendor budget review", limit: 2)

    #expect(results.map(\.document.id) == ["dup-1", "distinct"])
    #expect(results.allSatisfy { $0.score <= 1 })
  }

  @Test("removes a meeting's passages from the index")
  func remove() async throws {
    let index = try MemoryIndex(path: ":memory:")
    try await index.upsertMeeting(id: "m1", title: "Planning")
    try await index.upsert([document("d1", "m1", "Budget approved")])

    try await index.remove(meetingID: "m1")

    #expect(try await index.keywordSearch("budget").isEmpty)
    #expect(try await index.indexedPassageCount() == 0)
  }
}

@Suite("TermVector")
struct TermVectorTests {
  @Test("splits on anything but ASCII word characters, as JavaScript's \\w does")
  func asciiWords() {
    // "é" separates words in the TypeScript, so "café" counts as "caf".
    #expect(TermVector.embed("Café meetings_2026 the").keys.sorted() == ["caf", "meetings_2026"])
    #expect(TermVector.words(in: "Siobhán's roadmap") == ["Siobh", "n", "s", "roadmap"])
  }
}

extension MemoryIndex {
  /// Raw SQL, for building a database in an older shape.
  func execute(_ sql: String) throws {
    try db.execute(sql)
  }
}
