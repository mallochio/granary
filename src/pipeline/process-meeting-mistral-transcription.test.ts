import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createMistralVoxtralTranscriptionProvider } from "../providers/transcription/mistral-voxtral-transcription-provider"
import { processMeeting } from "./process-meeting"

describe("processMeeting with Mistral transcription", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("calls transcribe with the extracted audio path and biases it toward the title and attendees", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-mistral-process-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "media"), { recursive: true })
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "imported",
      sourceMediaPath: "source.mp4",
      localPath: meetingPath,
      createdAt: "now",
      updatedAt: "now",
      speakers: [],
      attendees: ["Siobhán O'Neill", "Tomasz Wróbel"],
    }))

    let transcribedPath = ""
    let requestBody: FormData | undefined
    const transcriptionProvider = createMistralVoxtralTranscriptionProvider({
      apiKey: "test",
      fetch: async (_url, init) => {
        requestBody = init?.body as FormData
        return new Response(JSON.stringify({
          segments: [{ speaker_id: "0", start: 1, end: 2, text: "Hello from Mistral" }],
        }))
      },
      readFile: async () => new Uint8Array([1]),
    })

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: {
        async transcribe(audioPath, options) {
          transcribedPath = audioPath
          return transcriptionProvider.transcribe(audioPath, options)
        },
      },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
      llmProvider: { async complete() { return { text: "# Summary\nDone" } } },
    })

    expect(transcribedPath).toEndWith("media/audio.wav")
    expect(requestBody?.getAll("context_bias")).toEqual(["Planning", "Siobhán O'Neill", "Tomasz Wróbel"])
    const transcript = await Bun.file(join(meetingPath, "analysis", "transcript.normalized.json")).json()
    expect(transcript.segments[0].text).toBe("Hello from Mistral")
  })
})
