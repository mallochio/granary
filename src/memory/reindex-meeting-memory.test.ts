import { Database } from "bun:sqlite"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { extractMemoryDocuments } from "./index-meeting-memory"
import { reindexMeetingMemory } from "./reindex-meeting-memory"
import { SqliteMemoryStore } from "./sqlite-memory-store"

describe("reindexMeetingMemory", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("indexes processed meeting artifacts into the memory store", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-reindex-fn-"))
    const meetingPath = join(tempDir, "m1")
    const analysisPath = join(meetingPath, "analysis")
    await mkdir(analysisPath, { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "processed",
      durationMs: 4000,
    }))
    await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify({
      speakers: [{ id: "A", label: "Alex" }],
      segments: [{ id: "t1", speakerId: "A", startMs: 0, endMs: 1000, text: "Budget approved." }],
    }))
    await Bun.write(join(analysisPath, "notes.md"), "## Decisions\nBudget approved.")

    const store = new SqliteMemoryStore(new Database(join(tempDir, "memory.db")))
    const result = await reindexMeetingMemory({ meetingPath, memoryStore: store })

    expect(result).toEqual({ reindexed: true, documentCount: extractMemoryDocuments({
      meetingId: "m1",
      meetingTitle: "Planning",
      transcript: {
        speakers: [{ id: "A", label: "Alex" }],
        segments: [{ id: "t1", speakerId: "A", startMs: 0, endMs: 1000, text: "Budget approved." }],
      },
      notes: "## Decisions\nBudget approved.",
    }).length })

    const results = await store.search({ query: "Budget", meetingId: "m1", limit: 5 })
    expect(results.length).toBeGreaterThan(0)
  })

  test("skips meetings that have not been processed", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-reindex-skip-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(meetingPath, { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Draft",
      status: "imported",
    }))

    const store = new SqliteMemoryStore(new Database(join(tempDir, "memory.db")))
    const result = await reindexMeetingMemory({ meetingPath, memoryStore: store })

    expect(result).toEqual({ reindexed: false, reason: "not_processed" })
  })
})
