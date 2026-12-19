import Foundation

/// What a passage in the index is: a transcript segment, the whole notes, or
/// one notes section by its heading.
public enum MemoryKind: String, Sendable, Codable, CaseIterable {
  case transcriptSegment = "transcript_segment"
  case noteSection = "note_section"
  case decision
  case actionItem = "action_item"
  case openQuestion = "open_question"
  case meetingSummary = "meeting_summary"
}

/// One searchable passage of a meeting.
public struct MemoryDocument: Sendable, Equatable {
  public let id: String
  public let meetingID: String
  public let kind: MemoryKind
  public let speakerID: String?
  public let startMs: Int?
  public let endMs: Int?
  public let content: String

  public init(
    id: String,
    meetingID: String,
    kind: MemoryKind,
    speakerID: String? = nil,
    startMs: Int? = nil,
    endMs: Int? = nil,
    content: String
  ) {
    self.id = id
    self.meetingID = meetingID
    self.kind = kind
    self.speakerID = speakerID
    self.startMs = startMs
    self.endMs = endMs
    self.content = content
  }
}

/// A passage found by a search, with its meeting's title and its score.
public struct MemoryHit: Sendable, Equatable {
  public let document: MemoryDocument
  public let meetingTitle: String?
  public let score: Double
}

/// The memory index: every meeting's transcript segments and notes in SQLite,
/// searched with FTS5 (`porter unicode61`: "delays" finds "delayed") and ranked
/// by BM25, then blended with a term-vector cosine and reranked for variety.
/// A port of Granary's TypeScript `SqliteMemoryStore` and `hybridMemorySearch`,
/// on the system SQLite, which Apple builds with FTS5
/// (https://sqlite.org/fts5.html). The schema is the TypeScript one, so a
/// database it wrote opens here too.
public actor MemoryIndex {
  let db: SQLiteConnection

  /// Opens (creating) the database at `path`; ":memory:" for a throwaway one.
  public init(path: String) throws {
    let db = try SQLiteConnection(path: path)
    try db.execute(
      """
      CREATE TABLE IF NOT EXISTS meetings (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL,
        duration_ms INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS memory_documents (
        id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL, kind TEXT NOT NULL,
        speaker_id TEXT, start_ms INTEGER, end_ms INTEGER, content TEXT NOT NULL,
        metadata_json TEXT NOT NULL, created_at TEXT NOT NULL,
        FOREIGN KEY (meeting_id) REFERENCES meetings(id));
      """
    )
    // memory_fts is derived from memory_documents. A database whose index was
    // built before the porter tokenizer gets it rebuilt from the stored passages.
    let existing = try db.query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'memory_fts'")
    if existing.first?.first?.text?.contains("porter") != true {
      try db.execute(
        """
        BEGIN;
        DROP TABLE IF EXISTS memory_fts;
        CREATE VIRTUAL TABLE memory_fts USING fts5(content, document_id UNINDEXED, tokenize = 'porter unicode61');
        INSERT INTO memory_fts (content, document_id) SELECT content, id FROM memory_documents;
        COMMIT;
        """
      )
    }
    self.db = db
  }

  public func upsertMeeting(id: String, title: String, status: String = "processed", durationMs: Int? = nil) throws {
    let now = Date.now.ISO8601Format()
    try db.query(
      """
      INSERT INTO meetings (id, title, status, duration_ms, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET title = excluded.title, status = excluded.status,
        duration_ms = excluded.duration_ms, updated_at = excluded.updated_at
      """,
      [.text(id), .text(title), .text(status), durationMs.map { .integer($0) } ?? .null, .text(now), .text(now)]
    )
  }

  public func upsert(_ documents: [MemoryDocument]) throws {
    let now = Date.now.ISO8601Format()
    try db.execute("BEGIN")
    do {
      for document in documents {
        try db.query(
          """
          INSERT INTO memory_documents (id, meeting_id, kind, speaker_id, start_ms, end_ms, content, metadata_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET content = excluded.content, metadata_json = excluded.metadata_json, kind = excluded.kind
          """,
          [
            .text(document.id), .text(document.meetingID), .text(document.kind.rawValue),
            document.speakerID.map { .text($0) } ?? .null,
            document.startMs.map { .integer($0) } ?? .null,
            document.endMs.map { .integer($0) } ?? .null,
            .text(document.content), .text("{}"), .text(now),
          ]
        )
        try db.query("DELETE FROM memory_fts WHERE document_id = ?", [.text(document.id)])
        try db.query("INSERT INTO memory_fts (content, document_id) VALUES (?, ?)", [.text(document.content), .text(document.id)])
      }
      try db.execute("COMMIT")
    } catch {
      try? db.execute("ROLLBACK")
      throw error
    }
  }

  /// Removes a meeting and its passages from the index (never its files).
  public func remove(meetingID: String) throws {
    try db.query(
      "DELETE FROM memory_fts WHERE document_id IN (SELECT id FROM memory_documents WHERE meeting_id = ?)",
      [.text(meetingID)])
    try db.query("DELETE FROM memory_documents WHERE meeting_id = ?", [.text(meetingID)])
    try db.query("DELETE FROM meetings WHERE id = ?", [.text(meetingID)])
  }

  /// The ids of the meetings in the index.
  public func meetingIDs() throws -> Set<String> {
    Set(try db.query("SELECT id FROM meetings").compactMap { $0.first?.text })
  }

  /// BM25 keyword matches, best first: each query word (up to 10) as a prefix,
  /// any of them. Scores are `-bm25()`, so higher is better and unbounded.
  public func keywordSearch(_ query: String, meetingID: String? = nil, limit: Int = 10) throws -> [MemoryHit] {
    let tokens = TermVector.words(in: query).prefix(10)
    guard !tokens.isEmpty else {
      return []
    }
    var sql = """
      SELECT d.id, d.meeting_id, d.kind, d.speaker_id, d.start_ms, d.end_ms, d.content, m.title, -bm25(memory_fts) AS score
      FROM memory_fts f JOIN memory_documents d ON d.id = f.document_id
      LEFT JOIN meetings m ON m.id = d.meeting_id
      WHERE memory_fts MATCH ?
      """
    var values: [SQLiteValue] = [.text(tokens.map { "\"\($0)\"*" }.joined(separator: " OR "))]
    if let meetingID {
      sql += " AND d.meeting_id = ?"
      values.append(.text(meetingID))
    }
    sql += " ORDER BY score DESC LIMIT ?"
    values.append(.integer(limit))
    return try db.query(sql, values).map { row in
      MemoryHit(
        document: MemoryDocument(
          id: row[0].text ?? "",
          meetingID: row[1].text ?? "",
          kind: MemoryKind(rawValue: row[2].text ?? "") ?? .noteSection,
          speakerID: row[3].text,
          startMs: row[4].integer,
          endMs: row[5].integer,
          content: row[6].text ?? ""
        ),
        meetingTitle: row[7].text,
        score: row[8].real ?? 0
      )
    }
  }

  /// The search Granary shows: keyword matches (three times `limit`), their
  /// BM25 scaled into [0, 1] by the best one before it is blended 0.6 to 0.4
  /// with the query's cosine to each passage (unscaled, BM25 swamped the cosine
  /// and the reranker's redundancy penalty), then reranked by MMR.
  public func search(_ query: String, meetingID: String? = nil, limit: Int = 10) throws -> [MemoryHit] {
    let keyword = try keywordSearch(query, meetingID: meetingID, limit: limit * 3)
    let queryVector = TermVector.embed(query)
    let best = max(0, keyword.map(\.score).max() ?? 0)
    let blended = keyword.map { hit in
      let keywordScore = best > 0 ? max(0, hit.score) / best : 0
      let vectorScore = TermVector.cosine(queryVector, TermVector.embed(hit.document.content))
      return MemoryHit(document: hit.document, meetingTitle: hit.meetingTitle, score: keywordScore * 0.6 + vectorScore * 0.4)
    }
    let byID = Dictionary(blended.map { ($0.document.id, $0) }, uniquingKeysWith: { first, _ in first })
    let candidates = blended.map { MMR.Candidate(id: $0.document.id, content: $0.document.content, score: $0.score) }
    return MMR.rerank(candidates, limit: limit).compactMap { byID[$0.id] }
  }

  /// How many passages the full-text index holds.
  public func indexedPassageCount() throws -> Int {
    try db.query("SELECT count(*) FROM memory_fts").first?.first?.integer ?? 0
  }
}
