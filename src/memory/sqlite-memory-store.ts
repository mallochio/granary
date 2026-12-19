import type { Database } from "bun:sqlite"
import { embedText, serializeEmbedding } from "./local-embedding"
import type {
  MeetingMemoryRecord,
  MeetingMemoryStore,
  MemoryDocument,
  MemoryDocumentKind,
  MemorySearchInput,
  MemorySearchResult,
} from "./memory-store"

export class SqliteMemoryStore implements MeetingMemoryStore {
  constructor(private readonly db: Database) {
    this.init()
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meetings (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memory_documents (
        id TEXT PRIMARY KEY,
        meeting_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        speaker_id TEXT,
        start_ms INTEGER,
        end_ms INTEGER,
        content TEXT NOT NULL,
        metadata_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (meeting_id) REFERENCES meetings(id)
      );

    `)
    this.ensureStemmedFtsIndex()
  }

  // memory_fts is derived from memory_documents. Databases created before the porter
  // tokenizer have an unstemmed index, so rebuild it from the stored passages.
  private ensureStemmedFtsIndex() {
    const existing = this.db
      .query("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'memory_fts'")
      .get() as { sql: string } | null
    if (existing?.sql.includes("porter")) return

    this.db.transaction(() => {
      this.db.exec(`
        DROP TABLE IF EXISTS memory_fts;
        CREATE VIRTUAL TABLE memory_fts USING fts5(
          content,
          document_id UNINDEXED,
          tokenize = 'porter unicode61'
        );
        INSERT INTO memory_fts (content, document_id) SELECT content, id FROM memory_documents;
      `)
    })()
  }

  async upsertMeeting(input: MeetingMemoryRecord): Promise<void> {
    const now = new Date().toISOString()
    const stmt = this.db.prepare(`
      INSERT INTO meetings (id, title, status, duration_ms, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        status = excluded.status,
        duration_ms = excluded.duration_ms,
        updated_at = excluded.updated_at
    `)
    stmt.run(input.id, input.title, input.status, input.durationMs ?? null, now, now)
  }

  async upsertDocuments(documents: MemoryDocument[]): Promise<void> {
    const now = new Date().toISOString()
    
    const insertDoc = this.db.prepare(`
      INSERT INTO memory_documents (id, meeting_id, kind, speaker_id, start_ms, end_ms, content, metadata_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        content = excluded.content,
        metadata_json = excluded.metadata_json,
        kind = excluded.kind
    `)

    const insertFts = this.db.prepare(`
      INSERT INTO memory_fts (content, document_id) VALUES (?, ?)
    `)

    const deleteFts = this.db.prepare(`
      DELETE FROM memory_fts WHERE document_id = ?
    `)

    this.db.transaction(() => {
      for (const doc of documents) {
        const metadata = {
          ...doc.metadata,
          embedding: serializeEmbedding(embedText(doc.content)),
        }
        insertDoc.run(
          doc.id,
          doc.meetingId,
          doc.kind,
          doc.speakerId ?? null,
          doc.startMs ?? null,
          doc.endMs ?? null,
          doc.content,
          JSON.stringify(metadata),
          now
        )

        deleteFts.run(doc.id)
        insertFts.run(doc.content, doc.id)
      }
    })()
  }

  async search(input: MemorySearchInput): Promise<MemorySearchResult[]> {
    const limit = input.limit ?? 10
    
    // Using bm25() for basic scoring in FTS5
    // FTS5 MATCH syntax expects standard text queries.
    // Replace FTS5 breaking characters with spaces.
    // Limit to 10 tokens to avoid massive OR queries.
    const tokens = input.query
      .replace(/[^\w\s]/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 10)

    if (tokens.length === 0) {
      return []
    }

    const sanitizedQuery = tokens.map(t => `"${t}"*`).join(" OR ")

    let sql = `
      SELECT d.*, m.title as meeting_title, -bm25(memory_fts) as score
      FROM memory_fts f
      JOIN memory_documents d ON d.id = f.document_id
      LEFT JOIN meetings m ON m.id = d.meeting_id
      WHERE memory_fts MATCH ?
    `
    const args: (string | number)[] = [sanitizedQuery]

    if (input.meetingId) {
      sql += " AND d.meeting_id = ?"
      args.push(input.meetingId)
    }

    sql += " ORDER BY score DESC LIMIT ?"
    args.push(limit)

    const stmt = this.db.prepare(sql)
    const rows = stmt.all(...args) as Array<{
      id: string
      meeting_id: string
      kind: string
      speaker_id: string | null
      start_ms: number | null
      end_ms: number | null
      content: string
      metadata_json: string
      meeting_title: string | null
      score: number
    }>

    return rows.map(row => ({
      id: row.id,
      meetingId: row.meeting_id,
      kind: row.kind as MemoryDocumentKind,
      speakerId: row.speaker_id ?? undefined,
      startMs: row.start_ms ?? undefined,
      endMs: row.end_ms ?? undefined,
      content: row.content,
      metadata: row.meeting_title
        ? { ...JSON.parse(row.metadata_json), meetingTitle: row.meeting_title }
        : JSON.parse(row.metadata_json),
      score: row.score,
      source: "keyword"
    }))
  }
}
