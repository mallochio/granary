import { describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"

import { SqliteMemoryStore } from "./sqlite-memory-store"
import { hybridMemorySearch } from "./hybrid-search"

describe("hybridMemorySearch", () => {
  test("returns hybrid results ranked above keyword-only noise", async () => {
    const db = new Database(":memory:")
    const store = new SqliteMemoryStore(db)

    await store.upsertMeeting({ id: "m1", title: "Roadmap", status: "processed" })
    await store.upsertDocuments([
      {
        id: "m1-t1",
        meetingId: "m1",
        kind: "transcript_segment",
        content: "We delayed the Q3 roadmap launch",
        metadata: {},
      },
    ])
    await store.upsertMeeting({ id: "m2", title: "Facilities", status: "processed" })
    await store.upsertDocuments([
      {
        id: "m2-t1",
        meetingId: "m2",
        kind: "transcript_segment",
        content: "Coffee machine maintenance schedule",
        metadata: {},
      },
    ])

    const results = await hybridMemorySearch(store, { query: "Q3 roadmap delay", limit: 3 })
    expect(results[0]?.meetingId).toBe("m1")
    expect(results[0]?.source).toBe("hybrid")
  })
})
