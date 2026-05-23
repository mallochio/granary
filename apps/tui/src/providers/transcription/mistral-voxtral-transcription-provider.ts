import { basename } from "node:path"
import { readFile } from "node:fs/promises"

import type { TranscriptionProvider } from "../../extension-api/extension-registry"
import {
  mapMistralTranscriptionToSpeakerTranscript,
  type MistralTranscriptionResponse,
} from "./map-mistral-transcript"

export const DEFAULT_VOXTRAL_MODEL = "voxtral-mini-latest"
export const DEFAULT_MISTRAL_TRANSCRIPTIONS_URL = "https://api.mistral.ai/v1/audio/transcriptions"

export function createMistralVoxtralTranscriptionProvider(input: {
  apiKey: string
  model?: string
  fetch?: typeof fetch
  readFile?: typeof readFile
  endpoint?: string
}): TranscriptionProvider {
  const doFetch = input.fetch ?? fetch
  const doReadFile = input.readFile ?? readFile
  const model = input.model ?? DEFAULT_VOXTRAL_MODEL
  const endpoint = input.endpoint ?? DEFAULT_MISTRAL_TRANSCRIPTIONS_URL

  return {
    async transcribe(audioPath: string) {
      const fileBytes = await doReadFile(audioPath)
      const form = new FormData()
      form.append("file", new Blob([fileBytes]), basename(audioPath))
      form.append("model", model)
      form.append("diarize", "true")
      form.append("timestamp_granularities", "segment")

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
