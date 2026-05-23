import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"

import { hybridMemorySearch } from "./hybrid-search"
import { SqliteMemoryStore } from "./sqlite-memory-store"

describe("memory corpus integration", () => {
  test("surfaces roadmap meeting over unrelated facilities meeting", async () => {
    const db = new Database(":memory:")
    const store = new SqliteMemoryStore(db)

    await store.upsertMeeting({ id: "roadmap", title: "Q3 Roadmap", status: "processed" })
    await store.upsertDocuments([
      {
        id: "roadmap-1",
        meetingId: "roadmap",
        kind: "transcript_segment",
        content: "We agreed to delay the Q3 roadmap launch by two weeks",
        metadata: {},
      },
    ])

    await store.upsertMeeting({ id: "facilities", title: "Facilities", status: "processed" })
    await store.upsertDocuments([
      {
        id: "facilities-1",
        meetingId: "facilities",
        kind: "transcript_segment",
        content: "The coffee machine vendor arrives on Tuesday",
        metadata: {},
      },
    ])

    const results = await hybridMemorySearch(store, { query: "Q3 roadmap delay", limit: 2 })
    expect(results[0]?.meetingId).toBe("roadmap")
    expect(results.some((result) => result.meetingId === "facilities")).toBe(false)
  })
})
