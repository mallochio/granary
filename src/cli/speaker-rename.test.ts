import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildGranaryRuntime } from "./granary-runtime"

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
})
