import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { buildGranaryRuntime } from "./granary-runtime"
import { FileMeetingStore } from "../storage/file-meeting-store"

describe("buildGranaryRuntime CLI", () => {
  let tempDir = ""
  let output = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
    output = ""
  })

  test("logs prints processing log and progress summary", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-logs-"))
    const meetingPath = join(tempDir, "meetings", "m1", "analysis")
    await mkdir(meetingPath, { recursive: true })
    await Bun.write(
      join(meetingPath, "processing-log.jsonl"),
      `${JSON.stringify({ stage: "transcription", status: "completed" })}\n`,
    )

    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["logs", "m1"])
    expect(result.exitCode).toBe(0)
    expect(output).toContain("transcription")
  })

  test("export writes markdown bundle", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-export-cli-"))
    const mediaPath = join(tempDir, "v.mp4")
    await Bun.write(mediaPath, "fake")
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const meeting = await store.importMedia(mediaPath, { id: "m1", title: "Sync" })
    await mkdir(join(meeting.localPath, "analysis"), { recursive: true })
    await Bun.write(join(meeting.localPath, "analysis", "notes.md"), "# Notes")
    await Bun.write(
      join(meeting.localPath, "analysis", "transcript.normalized.json"),
      JSON.stringify({
        speakers: [],
        segments: [{ id: "t1", speakerId: "s1", startMs: 0, endMs: 1000, text: "Hi" }],
      }),
    )

    const outPath = join(tempDir, "out.md")
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["export", "m1", outPath])
    expect(result.exitCode).toBe(0)
    expect(await Bun.file(outPath).text()).toContain("Hi")
  })

  test("version prints package version", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-ver-"))
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: {},
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["version"])
    expect(result.exitCode).toBe(0)
    expect(output).toMatch(/granary \d+\.\d+\.\d+/)
  })

  test("chat --all uses demo LLM", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-chat-"))
    const runtime = buildGranaryRuntime({
      granaryHome: tempDir,
      env: { GRANARY_LLM_PROVIDER: "demo" },
      stdout: { write(text) { output += text } },
    })
    const result = await runtime.run(["chat", "--all", "roadmap"])
    expect(result.exitCode).toBe(0)
    expect(output).toContain("Thinking")
  })
})
