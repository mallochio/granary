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
})
