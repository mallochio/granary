import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"

import { hybridMemorySearch } from "./hybrid-search"
import { SqliteMemoryStore } from "./sqlite-memory-store"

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

  test("keeps keyword scores on the cosine scale so MMR can drop duplicates", async () => {
    const store = new SqliteMemoryStore(new Database(":memory:"))
    await store.upsertMeeting({ id: "m1", title: "Planning", status: "processed" })
    const passages = [
      ["dup-1", "Vendor budget review moved to March"],
      ["dup-2", "Vendor budget review moved to March"],
      ["distinct", "Vendor budget review for the hiring plan next quarter"],
      ...Array.from({ length: 12 }, (_, index) => [`filler-${index}`, `Coffee machine note ${index}`]),
    ]
    await store.upsertDocuments(
      passages.map(([id, content]) => ({
        id,
        meetingId: "m1",
        kind: "transcript_segment" as const,
        content,
        metadata: {},
      })),
    )

    const results = await hybridMemorySearch(store, { query: "vendor budget review", limit: 2 })

    expect(results.map((result) => result.id)).toEqual(["dup-1", "distinct"])
    for (const result of results) {
      expect(result.score).toBeLessThanOrEqual(1)
    }
  })
})
