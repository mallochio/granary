import type { Database } from "bun:sqlite"
import type { MeetingMemoryRecord, MeetingMemoryStore, MemoryDocument, MemorySearchInput, MemorySearchResult } from "./memory-store"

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

      CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
        content,
        document_id UNINDEXED
      );
    `)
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
        insertDoc.run(
          doc.id,
          doc.meetingId,
          doc.kind,
          doc.speakerId ?? null,
          doc.startMs ?? null,
          doc.endMs ?? null,
          doc.content,
          JSON.stringify(doc.metadata),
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
    // Note: FTS5 returns negative bm25() scores natively (lower is better in its internal rank), 
    // so we multiply by -1 to get a positive score where higher is better for our app logic.
    let sql = `
      SELECT d.*, -bm25(memory_fts) as score
      FROM memory_fts f
      JOIN memory_documents d ON d.id = f.document_id
      WHERE memory_fts MATCH ?
    `
    const args: any[] = [input.query]

    if (input.meetingId) {
      sql += ` AND d.meeting_id = ?`
      args.push(input.meetingId)
    }

    sql += ` ORDER BY score DESC LIMIT ?`
    args.push(limit)

    const stmt = this.db.prepare(sql)
    const rows = stmt.all(...args) as any[]

    return rows.map(row => ({
      id: row.id,
      meetingId: row.meeting_id,
      kind: row.kind,
      speakerId: row.speaker_id,
      startMs: row.start_ms,
      endMs: row.end_ms,
      content: row.content,
      metadata: JSON.parse(row.metadata_json),
      score: row.score,
      source: "keyword"
    }))
  }
}
