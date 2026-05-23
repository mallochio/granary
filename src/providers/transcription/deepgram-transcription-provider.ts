import type { TranscriptionProvider } from "../../extension-api/extension-registry"
import type { SpeakerTranscript } from "../../domain/transcript"

export function createDeepgramTranscriptionProvider(input: {
  apiKey: string
  fetch?: typeof fetch
}): TranscriptionProvider {
  return {
    async transcribe(path: string): Promise<SpeakerTranscript> {
      if (!input.apiKey) {
        throw new Error("DEEPGRAM_API_KEY is required for Deepgram transcription")
      }

      const file = Bun.file(path)
      const response = await (input.fetch ?? fetch)("https://api.deepgram.com/v1/listen?diarize=true&punctuate=true", {
        method: "POST",
        headers: {
          Authorization: `Token ${input.apiKey}`,
          "Content-Type": file.type || "audio/wav",
        },
        body: file,
      })

      if (!response.ok) {
        throw new Error(`Deepgram transcription failed: ${response.status}`)
      }

      const payload = await response.json() as {
        results?: { channels?: Array<{ alternatives?: Array<{ transcript?: string }> }> }
      }
      const text = payload.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? ""

      return {
        speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
        segments: text
          ? [{ id: "t1", speakerId: "speaker_a", startMs: 0, endMs: 1000, text }]
          : [],
      }
    },
  }
}
