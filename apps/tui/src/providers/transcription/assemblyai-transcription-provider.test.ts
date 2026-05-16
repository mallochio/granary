import { describe, expect, test } from "bun:test"

import { createAssemblyAiTranscriptionProvider } from "./assemblyai-transcription-provider"

describe("AssemblyAI transcription provider", () => {
  test("uploads audio, waits for transcription, and maps response to segments", async () => {
    let fetchCount = 0
    let uploadBody: any

    const provider = createAssemblyAiTranscriptionProvider({
      apiKey: "test-key",
      fetch: async (url, init) => {
        fetchCount++
        
        // 1. Upload audio
        if (url === "https://api.assemblyai.com/v2/upload") {
          uploadBody = init?.body
          return new Response(JSON.stringify({ upload_url: "https://example.com/audio.wav" }))
        }
        
        // 2. Submit transcription
        if (url === "https://api.assemblyai.com/v2/transcript" && init?.method === "POST") {
          const body = JSON.parse(init.body as string)
          expect(body.audio_url).toBe("https://example.com/audio.wav")
          expect(body.speaker_labels).toBe(true)
          return new Response(JSON.stringify({ id: "tx-123" }))
        }

        // 3. Poll transcription status
        if (url === "https://api.assemblyai.com/v2/transcript/tx-123") {
          // Simulate one processing poll then completion
          if (fetchCount === 3) {
            return new Response(JSON.stringify({ status: "processing" }))
          }
          return new Response(JSON.stringify({
            status: "completed",
            utterances: [
              { speaker: "A", start: 1000, end: 2000, text: "Hello" },
              { speaker: "B", start: 2500, end: 3000, text: "Hi" }
            ]
          }))
        }

        throw new Error(`Unexpected fetch: ${url}`)
      },
      readFile: async () => new Uint8Array([1, 2, 3]), // Mock file read
      pollIntervalMs: 0 // No delay in tests
    })

    const result = await provider.transcribe({
      audioPath: "test.wav",
      meetingId: "m1"
    })

    // Assert file was "uploaded"
    expect(uploadBody).toEqual(new Uint8Array([1, 2, 3]))

    // Assert results mapped correctly
    expect(result.speakers).toEqual([
      { id: "A", label: "Speaker A", source: "AssemblyAI" },
      { id: "B", label: "Speaker B", source: "AssemblyAI" }
    ])
    
    expect(result.segments).toEqual([
      { id: "m1-A-1", speakerId: "A", startMs: 1000, endMs: 2000, text: "Hello" },
      { id: "m1-B-2", speakerId: "B", startMs: 2500, endMs: 3000, text: "Hi" }
    ])
  })
})
