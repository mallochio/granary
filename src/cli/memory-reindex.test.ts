import { Database } from "bun:sqlite"
import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { buildGranaryRuntime } from "./granary-runtime"

async function seedProcessedMeeting(root: string, meetingId = "m1") {
  const meetingPath = join(root, "meetings", meetingId)
  const analysisPath = join(meetingPath, "analysis")
  await mkdir(analysisPath, { recursive: true })
  await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
    id: meetingId,
    title: "Planning",
    status: "processed",
    durationMs: 5000,
    speakers: [{ id: "speaker_a", label: "Speaker A" }],
  }))
  await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify({
    speakers: [{ id: "speaker_a", label: "Speaker A" }],
    segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text: "Let's align on the roadmap." }],
  }))
  await Bun.write(join(analysisPath, "notes.md"), "## Summary\nRoadmap discussion.\n")
}

describe("memory reindex command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("reindexes memory for a processed meeting", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-reindex-"))
    await seedProcessedMeeting(tempDir)

    let output = ""
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })

    const result = await runtime.run(["memory", "reindex", "m1"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Re-indexed memory for m1")

    const store = new SqliteMemoryStore(new Database(join(tempDir, "memory.db")))
    const results = await store.search({ query: "roadmap", meetingId: "m1", limit: 5 })
    expect(results.some((row) => row.content.includes("roadmap"))).toBe(true)
  })

  test("returns exit code 1 when meeting is not processed", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-reindex-"))
    const meetingPath = join(tempDir, "meetings", "m1")
    await mkdir(meetingPath, { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Draft",
      status: "imported",
      speakers: [],
    }))

    let output = ""
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })

    const result = await runtime.run(["memory", "reindex", "m1"])

    expect(result.exitCode).toBe(1)
    expect(output).toContain("Nothing to reindex for m1")
  })
})
