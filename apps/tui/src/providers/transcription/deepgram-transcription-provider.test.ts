import { describe, expect, test } from "bun:test"

import { createDeepgramTranscriptionProvider } from "./deepgram-transcription-provider"

describe("deepgram transcription provider", () => {
  test("fails fast without API key", async () => {
    const provider = createDeepgramTranscriptionProvider({ apiKey: "" })
    await expect(provider.transcribe("audio.wav")).rejects.toThrow(/DEEPGRAM_API_KEY/)
  })
})
