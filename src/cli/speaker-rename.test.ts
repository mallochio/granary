import { afterEach, describe, expect, test } from "bun:test"
import { Database } from "bun:sqlite"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { buildGranaryRuntime } from "./granary-runtime"

async function seedProcessedMeeting(root: string) {
  const meetingPath = join(root, "meetings", "m1")
  const analysisPath = join(meetingPath, "analysis")
  await mkdir(analysisPath, { recursive: true })
  await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
    id: "m1",
    title: "Planning",
    status: "processed",
    speakers: [{ id: "speaker_a", label: "Speaker A" }],
  }))
  await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify({
    speakers: [{ id: "speaker_a", label: "Speaker A" }],
    segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text: "Hello from Speaker A." }],
  }))
  await Bun.write(join(analysisPath, "notes.md"), "## Summary\nSpeaker A joined the call.\n")
}

describe("speaker commands", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("renames a speaker label in meeting.json", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-speaker-"))
    const meetingPath = join(tempDir, "meetings", "m1")
    await mkdir(meetingPath, { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "processed",
      speakers: [{ id: "speaker_a", label: "Speaker A" }]
    }))
    let output = ""
    const runtime = buildGranaryRuntime({ granaryHome: tempDir, env: {}, stdout: { write(text) { output += text } } })

    const result = await runtime.run(["rename-speaker", "m1", "speaker_a", "Sid"])

    expect(result.exitCode).toBe(0)
    const meeting = await Bun.file(join(meetingPath, "meeting.json")).json()
    expect(meeting.speakers[0]).toEqual({ id: "speaker_a", label: "Sid", source: "user" })
    expect(output).toContain("speaker_a -> Sid")
  })

  test("reindexes memory after renaming a processed meeting speaker", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-speaker-reindex-"))
    await seedProcessedMeeting(tempDir)

    let output = ""
    const runtime = buildGranaryRuntime({ granaryHome: tempDir, env: {}, stdout: { write(text) { output += text } } })

    const result = await runtime.run(["rename-speaker", "m1", "speaker_a", "Sid"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Re-indexed memory for m1")

    const store = new SqliteMemoryStore(new Database(join(tempDir, "memory.db")))
    const results = await store.search({ query: "Speaker", meetingId: "m1", limit: 5 })
    expect(results.length).toBeGreaterThan(0)
  })
})
