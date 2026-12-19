import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import { SqliteMemoryStore } from "./sqlite-memory-store"

describe("SqliteMemoryStore", () => {
  test("upserts and searches documents using FTS", async () => {
    const db = new Database(":memory:")
    const store = new SqliteMemoryStore(db)
    
    await store.upsertMeeting({ id: "m1", title: "Product Sync", status: "processed" })
    await store.upsertDocuments([{
      id: "d1",
      meetingId: "m1",
      kind: "action_item",
      content: "We need to fix the onboarding flow.",
      metadata: { priority: "high" }
    }, {
      id: "d2",
      meetingId: "m1",
      kind: "note_section",
      content: "Discussed the new pricing model.",
      metadata: {}
    }])

    const results = await store.search({ query: "onboarding flow" })
    
    expect(results.length).toBe(1)
    expect(results[0].id).toBe("d1")
    expect(results[0].content).toBe("We need to fix the onboarding flow.")
    expect(results[0].kind).toBe("action_item")
    expect(results[0].source).toBe("keyword")
    expect(results[0].score).toBeGreaterThan(0)
    expect(results[0].metadata.priority).toBe("high")
    expect(results[0].metadata.meetingTitle).toBe("Product Sync")
    expect(typeof results[0].metadata.embedding).toBe("string")
  })

  test("returns empty array for empty or punctuation-only queries", async () => {
    const db = new Database(":memory:")
    const store = new SqliteMemoryStore(db)
    
    await store.upsertMeeting({ id: "m1", title: "Product Sync", status: "processed" })
    await store.upsertDocuments([{
      id: "d1", meetingId: "m1", kind: "action_item", content: "We need to fix.", metadata: {}
    }])

    const emptyRes = await store.search({ query: "   " })
    const punctRes = await store.search({ query: "?!@" })
    
    expect(emptyRes).toEqual([])
    expect(punctRes).toEqual([])
  })

  test("upgrades an unstemmed index from the previous schema so word forms match", async () => {
    const db = new Database(":memory:")
    db.exec(`
      CREATE TABLE meetings (id TEXT PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL,
        duration_ms INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE memory_documents (id TEXT PRIMARY KEY, meeting_id TEXT NOT NULL, kind TEXT NOT NULL,
        speaker_id TEXT, start_ms INTEGER, end_ms INTEGER, content TEXT NOT NULL,
        metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE VIRTUAL TABLE memory_fts USING fts5(content, document_id UNINDEXED);
      INSERT INTO meetings VALUES ('m1', 'Roadmap', 'processed', NULL, 'x', 'x');
      INSERT INTO memory_documents VALUES ('d1', 'm1', 'transcript_segment', NULL, NULL, NULL,
        'We delayed the launch', '{"source":"old"}', 'x');
      INSERT INTO memory_fts (content, document_id) VALUES ('We delayed the launch', 'd1');
    `)
    const unstemmed = db.query("SELECT document_id FROM memory_fts WHERE memory_fts MATCH ?").all('"delays"*')
    expect(unstemmed).toEqual([])

    const store = new SqliteMemoryStore(db)
    const results = await store.search({ query: "delays" })

    expect(results.map((result) => result.id)).toEqual(["d1"])
    expect(results[0].metadata.source).toBe("old")
    expect(results[0].metadata.meetingTitle).toBe("Roadmap")

    // Opening the upgraded database again keeps one index row per passage.
    new SqliteMemoryStore(db)
    expect(db.query("SELECT count(*) AS n FROM memory_fts").get()).toEqual({ n: 1 })
  })
})
