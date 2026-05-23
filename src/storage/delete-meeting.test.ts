import { Database } from "bun:sqlite"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { deleteMeeting } from "./delete-meeting"

describe("deleteMeeting", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("removes meeting files and memory rows", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-delete-"))
    await mkdir(join(tempDir, "meetings", "m1"), { recursive: true })
    await Bun.write(join(tempDir, "meetings", "m1", "meeting.json"), "{}")
    const db = new Database(join(tempDir, "memory.db"))
    const store = new SqliteMemoryStore(db)
    await store.upsertMeeting({ id: "m1", title: "Planning", status: "processed" })
    await store.upsertDocuments([{ id: "d1", meetingId: "m1", kind: "decision", content: "Delete me", metadata: {} }])

    await deleteMeeting({ granaryHome: tempDir, meetingId: "m1" })

    expect(await Bun.file(join(tempDir, "meetings", "m1", "meeting.json")).exists()).toBe(false)
    expect(await store.search({ query: "Delete" })).toEqual([])
  })
})
