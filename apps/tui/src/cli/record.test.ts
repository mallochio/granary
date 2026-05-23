import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm, mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { buildDefaultRuntime } from "./build-runtime"
import { FileMeetingStore } from "../storage/file-meeting-store"

describe("record command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("creates imported meeting and starts recording via provider", async () => {
    const platform = Object.getOwnPropertyDescriptor(process, "platform")
    Object.defineProperty(process, "platform", { value: "darwin" })
    tempDir = await mkdtemp(join(tmpdir(), "granary-record-"))
    let output = ""
    let startRecordingInput: any

    const runtime = buildDefaultRuntime({ 
      granaryHome: tempDir, 
      env: {}, 
      stdout: { write(text) { output += text } },
      recordingProvider: {
        async listDevices() { return [] },
        async startRecording(input) {
          startRecordingInput = input
          return {
            session: { meetingId: input.meetingId, title: input.title, outputPath: "out.wav", startedAt: "2026" },
            wait: async () => {},
            stop: () => {}
          }
        }
      }
    })

    const result = await runtime.run(["record", "Product Sync"])

    expect(result.exitCode).toBe(0)
    expect(startRecordingInput.title).toBe("Product Sync")
    
    // Check if the meeting was created in the store
    const store = new FileMeetingStore(join(tempDir, "meetings"))
    const meeting = await store.loadMeeting(startRecordingInput.meetingId)
    
    expect(meeting.title).toBe("Product Sync")
    expect(meeting.status).toBe("imported")
    expect(meeting.media).toEqual({ kind: "audio", originalPath: "media/original.wav" })
    expect(output).toContain("Recording Product Sync")
    if (platform) Object.defineProperty(process, "platform", platform)
  })
})
