import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "../storage/file-meeting-store"
import { buildGranaryRuntime } from "./granary-runtime"

describe("open command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("renders processed meeting artifacts by id", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-open-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    const analysisPath = join(meeting.localPath, "analysis")
    await mkdir(analysisPath)
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify({
      meetingId: "m1",
      events: [
        { id: "t1", type: "transcript", speakerId: "s1", startMs: 0, endMs: 1000, text: "Hello" },
        { id: "sig1", type: "social_signal", speakerId: "s1", startMs: 0, endMs: 1000, signal: "engaged" },
      ],
    }))
    await Bun.write(join(analysisPath, "social.normalized.json"), JSON.stringify({ signals: [{ id: "sig1", signal: "engaged" }] }))
    await Bun.write(join(analysisPath, "notes.md"), "# Notes")
    let output = ""

    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text }, isTTY: false },
    })
    const result = await runtime.run(["open", "m1", "--print"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Planning")
    expect(output).toContain("Hello [engaged")
  })
})
