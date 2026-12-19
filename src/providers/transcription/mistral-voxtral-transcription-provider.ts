import { readFile } from "node:fs/promises"
import { basename } from "node:path"

import type { TranscribeOptions, TranscriptionProvider } from "../../extension-api/extension-registry"
import {
  type MistralTranscriptionResponse,
  mapMistralTranscriptionToSpeakerTranscript,
} from "./map-mistral-transcript"

/** Voxtral Mini Transcribe 3 supports diarization, segment timestamps and context_bias.
 * https://docs.mistral.ai/studio/audio/speech-to-text */
export const DEFAULT_VOXTRAL_MODEL = "voxtral-mini-transcribe-3"
const MAX_CONTEXT_BIAS_ENTRIES = 50
export const DEFAULT_MISTRAL_TRANSCRIPTIONS_URL = "https://api.mistral.ai/v1/audio/transcriptions"

export function createMistralVoxtralTranscriptionProvider(input: {
  apiKey: string
  model?: string
  fetch?: typeof fetch
  readFile?: typeof readFile | ((path: string) => Promise<Blob>)
  endpoint?: string
  isOpenRouter?: boolean
}): TranscriptionProvider {
  const doFetch = input.fetch ?? fetch
  const doReadFile = input.readFile ?? readFile
  const model = input.model ?? (input.isOpenRouter ? "mistralai/voxtral-mini-transcribe" : DEFAULT_VOXTRAL_MODEL)
  const endpoint = input.endpoint ?? (input.isOpenRouter ? "https://openrouter.ai/api/v1/audio/transcriptions" : DEFAULT_MISTRAL_TRANSCRIPTIONS_URL)

  return {
    async transcribe(audioPath: string, options?: TranscribeOptions) {
      const fileBytes = await readAudioBytes(doReadFile, audioPath)

      if (input.isOpenRouter) {
        const base64Data = Buffer.from(fileBytes).toString("base64")
        const extension = audioPath.split(".").pop() || "wav"

        const response = await doFetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${input.apiKey}`,
          },
          body: JSON.stringify({
            model,
            input_audio: {
              data: base64Data,
              format: extension,
            },
          }),
        })

        if (!response.ok) {
          throw new Error(`OpenRouter transcription API error: ${response.status} ${await response.text()}`)
        }

        const data = (await response.json()) as MistralTranscriptionResponse
        return mapMistralTranscriptionToSpeakerTranscript(data)
      }

      const form = new FormData()
      form.append("file", new Blob([fileBytes]), basename(audioPath))
      form.append("model", model)
      form.append("diarize", "true")
      form.append("timestamp_granularities", "segment")
      // Mistral takes one context_bias field per entry; entries count against the model's
      // context window, so keep a short, deduplicated list.
      // https://docs.mistral.ai/studio/audio/speech-to-text/bias-context-and-vocabulary
      const contextBias = [...new Set((options?.contextBias ?? []).map((entry) => entry.trim()).filter(Boolean))]
      for (const entry of contextBias.slice(0, MAX_CONTEXT_BIAS_ENTRIES)) {
        form.append("context_bias", entry)
      }

      const response = await doFetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${input.apiKey}` },
        body: form,
      })

      if (!response.ok) {
        throw new Error(`Mistral transcription API error: ${response.status} ${await response.text()}`)
      }

      const data = (await response.json()) as MistralTranscriptionResponse
      return mapMistralTranscriptionToSpeakerTranscript(data)
    },
  }
}

async function readAudioBytes(doReadFile: typeof readFile | ((path: string) => Promise<Blob>), audioPath: string): Promise<Uint8Array> {
  const file = await doReadFile(audioPath)
  if (file instanceof Blob) return new Uint8Array(await file.arrayBuffer())
  return new Uint8Array(file)
}
