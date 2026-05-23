import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { exportMeetingBundle } from "./export-meeting"

describe("exportMeetingBundle", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("writes markdown bundle with transcript and notes", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-export-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Sync", status: "processed" }))
    await Bun.write(join(meetingPath, "analysis", "notes.md"), "# Summary\nDone")
    await Bun.write(join(meetingPath, "analysis", "transcript.normalized.json"), JSON.stringify({
      speakers: [],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text: "Hello" }],
    }))

    const outputPath = join(tempDir, "bundle.md")
    await exportMeetingBundle({ meetingPath, outputPath })
    const text = await Bun.file(outputPath).text()
    expect(text).toContain("Sync")
    expect(text).toContain("Hello")
    expect(text).toContain("Summary")
  })
})
