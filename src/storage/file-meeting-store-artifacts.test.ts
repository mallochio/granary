import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { FileMeetingStore } from "./file-meeting-store"

describe("FileMeetingStore.loadMeetingArtifacts", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("loads processed analysis artifacts and ignores a legacy social artifact", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-artifacts-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    const analysisPath = join(meeting.localPath, "analysis")
    await mkdir(analysisPath)
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify({ transcriptRows: [{ id: "t1", speakerId: "s1", startMs: 0, endMs: 1000, text: "Hello", signalIds: ["sig1"] }] }))
    await Bun.write(join(analysisPath, "social.normalized.json"), JSON.stringify({ signals: [{ id: "sig1", signal: "engaged" }] }))
    await Bun.write(join(analysisPath, "notes.md"), "# Notes")

    const artifacts = await store.loadMeetingArtifacts("m1")

    expect(artifacts.timeline.transcriptRows[0].text).toBe("Hello")
    expect(artifacts.notes).toBe("# Notes")
    expect(Object.keys(artifacts).sort()).toEqual(["notes", "timeline"])
  })

  test("loads artifacts when no social artifact exists", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-artifacts-"))
    const mediaPath = join(tempDir, "meeting.mp4")
    await Bun.write(mediaPath, "video")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Planning" })
    const analysisPath = join(meeting.localPath, "analysis")
    await mkdir(analysisPath)
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify({ meetingId: "m1", events: [] }))
    await Bun.write(join(analysisPath, "notes.md"), "# Notes")

    const artifacts = await store.loadMeetingArtifacts("m1")

    expect(artifacts.timeline.events).toEqual([])
    expect(artifacts.notes).toBe("# Notes")
  })
})
