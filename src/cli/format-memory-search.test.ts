import { Database } from "bun:sqlite"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { formatMemorySearchLines } from "./format-memory-search"

describe("formatMemorySearchLines", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
  })

  test("prefers metadata.meetingTitle when present", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-fmt-mem-"))
    const lines = await formatMemorySearchLines([
      {
        id: "d1",
        meetingId: "m1",
        kind: "transcript_segment",
        content: "Q3 roadmap",
        metadata: { meetingTitle: "Quarterly Planning" },
        score: 1,
        source: "hybrid",
      },
    ])

    expect(lines[0]).toContain("[Quarterly Planning]")
    expect(lines[0]).toContain("(transcript_segment)")
    expect(lines[0]).toContain("Q3 roadmap")
  })

  test("uses meetingTitle injected into search results from sqlite", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-fmt-mem-"))
    const store = new SqliteMemoryStore(new Database(join(tempDir, "memory.db")))
    await store.upsertMeeting({ id: "m1", title: "Quarterly Planning", status: "processed" })
    await store.upsertDocuments([
      {
        id: "d1",
        meetingId: "m1",
        kind: "transcript_segment",
        content: "Some text",
        metadata: {},
      },
    ])

    const lines = await formatMemorySearchLines(await store.search({ query: "Some" }))

    expect(lines[0]).toContain("[Quarterly Planning]")
  })
})
