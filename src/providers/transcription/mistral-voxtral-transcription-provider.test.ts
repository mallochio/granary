import { describe, expect, test } from "bun:test"

import {
  DEFAULT_MISTRAL_TRANSCRIPTIONS_URL,
  DEFAULT_VOXTRAL_MODEL,
  createMistralVoxtralTranscriptionProvider,
} from "./mistral-voxtral-transcription-provider"

describe("Mistral Voxtral transcription provider", () => {
  test("uploads audio with diarization and maps response to speaker transcript", async () => {
    let capturedBody: FormData | undefined

    const provider = createMistralVoxtralTranscriptionProvider({
      apiKey: "mistral-test-key",
      fetch: async (url, init) => {
        expect(url).toBe(DEFAULT_MISTRAL_TRANSCRIPTIONS_URL)
        expect(init?.method).toBe("POST")
        expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer mistral-test-key")
        capturedBody = init?.body as FormData
        return new Response(JSON.stringify({
          model: DEFAULT_VOXTRAL_MODEL,
          text: "Hello Hi",
          segments: [
            { speaker_id: "speaker_0", start: 1, end: 2, text: "Hello" },
            { speaker_id: "speaker_1", start: 2.5, end: 3.5, text: "Hi" },
          ],
        }))
      },
      readFile: async () => new Uint8Array([1, 2, 3]),
    })

    const result = await provider.transcribe("/tmp/meeting-audio.wav")

    expect(capturedBody?.get("model")).toBe(DEFAULT_VOXTRAL_MODEL)
    expect(capturedBody?.get("diarize")).toBe("true")
    expect(capturedBody?.get("timestamp_granularities")).toBe("segment")
    expect(result.segments).toHaveLength(2)
    expect(result.segments[0]).toMatchObject({ speakerId: "speaker_a", startMs: 1000, text: "Hello" })
    expect(result.segments[1]).toMatchObject({ speakerId: "speaker_b", startMs: 2500, text: "Hi" })
  })

  test("sends each context bias entry as its own form field, trimmed and deduplicated", async () => {
    let capturedBody: FormData | undefined
    const provider = createMistralVoxtralTranscriptionProvider({
      apiKey: "mistral-test-key",
      fetch: async (_url, init) => {
        capturedBody = init?.body as FormData
        return new Response(JSON.stringify({ model: DEFAULT_VOXTRAL_MODEL, text: "", segments: [] }))
      },
      readFile: async () => new Uint8Array([1]),
    })

    await provider.transcribe("/tmp/a.wav", {
      contextBias: ["Q3 Roadmap Sync", " Siobhán O'Neill ", "", "Q3 Roadmap Sync", "Alder Creek Design"],
    })
    expect(capturedBody?.getAll("context_bias")).toEqual(["Q3 Roadmap Sync", "Siobhán O'Neill", "Alder Creek Design"])

    await provider.transcribe("/tmp/a.wav")
    expect(capturedBody?.has("context_bias")).toBe(false)
  })

  test("surfaces API errors", async () => {
    const provider = createMistralVoxtralTranscriptionProvider({
      apiKey: "mistral-test-key",
      fetch: async () => new Response("invalid key", { status: 401 }),
      readFile: async () => new Uint8Array([]),
    })

    await expect(provider.transcribe("audio.wav")).rejects.toThrow("Mistral transcription API error: 401")
  })

  test("transcribes audio via OpenRouter Speech-to-Text when isOpenRouter is true", async () => {
    let capturedUrl = ""
    let capturedBody: { model?: string; input_audio?: { data?: string; format?: string } } | null = null

    const provider = createMistralVoxtralTranscriptionProvider({
      apiKey: "openrouter-test-key",
      isOpenRouter: true,
      fetch: async (url, init) => {
        capturedUrl = String(url)
        expect(init?.method).toBe("POST")
        expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer openrouter-test-key")
        expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("application/json")
        capturedBody = JSON.parse(init?.body as string)
        return new Response(JSON.stringify({
          text: "Transcribed audio message via OpenRouter",
        }))
      },
      readFile: async () => new Uint8Array([1, 2, 3]),
    })

    const result = await provider.transcribe("/tmp/meeting-audio.wav")

    expect(capturedUrl).toBe("https://openrouter.ai/api/v1/audio/transcriptions")
    expect(capturedBody.model).toBe("mistralai/voxtral-mini-transcribe")
    expect(capturedBody.input_audio.data).toBe(Buffer.from([1, 2, 3]).toString("base64"))
    expect(capturedBody.input_audio.format).toBe("wav")
    expect(result.segments).toHaveLength(1)
    expect(result.segments[0]).toMatchObject({ speakerId: "speaker_a", startMs: 0, text: "Transcribed audio message via OpenRouter" })
  })

  test("accepts Blob readers for OpenRouter Speech-to-Text", async () => {
    const provider = createMistralVoxtralTranscriptionProvider({
      apiKey: "openrouter-test-key",
      isOpenRouter: true,
      fetch: async (_url, init) => {
        const body = JSON.parse(init?.body as string)
        expect(body.input_audio.data).toBe(Buffer.from([1, 2, 3]).toString("base64"))
        return new Response(JSON.stringify({ text: "Blob audio" }))
      },
      readFile: async () => new Blob([new Uint8Array([1, 2, 3])]),
    })

    const result = await provider.transcribe("/tmp/meeting-audio.wav")

    expect(result.segments[0].text).toBe("Blob audio")
  })
})
