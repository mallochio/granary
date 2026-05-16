import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { createFileBackedTranscriptionProvider } from "./file-backed-transcription-provider"

describe("file-backed transcription provider", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("reads transcript from a JSON file", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-file-transcription-"))
    const transcriptPath = join(tempDir, "transcript.json")
    const transcriptData = {
      speakers: [
        { id: "speaker_a", label: "Alice", source: "diarization" },
        { id: "speaker_b", label: "Bob", source: "diarization" },
      ],
      segments: [
        { id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Hello Bob" },
        { id: "t2", speakerId: "speaker_b", startMs: 3500, endMs: 5000, text: "Hi Alice" },
      ],
    }
    await Bun.write(transcriptPath, JSON.stringify(transcriptData, null, 2))

    const provider = createFileBackedTranscriptionProvider(transcriptPath)
    const result = await provider.transcribe()

    expect(result.speakers).toEqual(transcriptData.speakers)
    expect(result.segments).toEqual(transcriptData.segments)
  })
})
