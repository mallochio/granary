import { Database } from "bun:sqlite"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { buildGranaryRuntime } from "./granary-runtime"

describe("memory search command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("returns formatted search results from the memory store", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-search-"))
    await mkdir(join(tempDir, "meetings"))
    
    // Seed DB
    const dbPath = join(tempDir, "memory.db")
    const store = new SqliteMemoryStore(new Database(dbPath))
    await store.upsertMeeting({ id: "m1", title: "Quarterly Planning", status: "processed" })
    await store.upsertDocuments([{
      id: "d1", meetingId: "m1", kind: "transcript_segment", content: "Let's align on the Q3 roadmap and target metrics.", metadata: {}
    }])

    let output = ""
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir, 
      env: {}, 
      stdout: { write(text) { output += text } }
    })

    const result = await runtime.run(["memory", "search", "Q3 roadmap"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Quarterly Planning")
    expect(output).toContain("Let's align on the Q3 roadmap")
  })
})
