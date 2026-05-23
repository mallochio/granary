import { rm } from "node:fs/promises"
import { join } from "node:path"
import { Database } from "bun:sqlite"

export async function deleteMeeting(input: { granaryHome: string; meetingId: string }): Promise<void> {
  const dbPath = join(input.granaryHome, "memory.db")
  const db = new Database(dbPath)
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS meetings (id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL, duration_ms INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS memory_documents (id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL, kind TEXT NOT NULL, speaker_id TEXT, start_ms INTEGER, end_ms INTEGER, content TEXT NOT NULL, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(content, document_id UNINDEXED);
    `)
    const documentRows = db.prepare("SELECT id FROM memory_documents WHERE meeting_id = ?").all(input.meetingId) as Array<{ id: string }>
    const deleteFts = db.prepare("DELETE FROM memory_fts WHERE document_id = ?")
    const deleteDocs = db.prepare("DELETE FROM memory_documents WHERE meeting_id = ?")
    const deleteMeetingRow = db.prepare("DELETE FROM meetings WHERE id = ?")
    db.transaction(() => {
      for (const row of documentRows) deleteFts.run(row.id)
      deleteDocs.run(input.meetingId)
      deleteMeetingRow.run(input.meetingId)
    })()
  } finally {
    db.close()
  }

  await rm(join(input.granaryHome, "meetings", input.meetingId), { recursive: true, force: true })
}
