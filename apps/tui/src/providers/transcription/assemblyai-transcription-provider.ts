import { readFile } from "node:fs/promises"
import type { TranscriptionProvider, SpeakerTranscript } from "../../pipeline/process-meeting"

export function createAssemblyAiTranscriptionProvider(input: {
  apiKey: string
  fetch?: typeof fetch
  readFile?: typeof readFile
  pollIntervalMs?: number
}): TranscriptionProvider {
  const doFetch = input.fetch ?? fetch
  const doReadFile = input.readFile ?? readFile
  const pollInterval = input.pollIntervalMs ?? 5000

  async function api(path: string, init?: RequestInit) {
    const res = await doFetch(`https://api.assemblyai.com/v2${path}`, {
      ...init,
      headers: {
        "Authorization": input.apiKey,
        ...init?.headers,
      },
    })
    if (!res.ok) {
      throw new Error(`AssemblyAI API error: ${res.status} ${await res.text()}`)
    }
    return res.json()
  }

  return {
    async transcribe({ audioPath, meetingId, options }) {
      // 1. Upload the local file
      const fileData = await doReadFile(audioPath)
      const uploadRes = await api("/upload", {
        method: "POST",
        body: fileData,
        headers: { "Content-Type": "application/octet-stream" },
      })
      const audioUrl = uploadRes.upload_url

      // 2. Start transcription
      const body: any = {
        audio_url: audioUrl,
        speaker_labels: true,
      }
      
      if (options?.speakersExpected) body.speakers_expected = options.speakersExpected
      if (options?.minSpeakersExpected || options?.maxSpeakersExpected) {
        body.speaker_options = {}
        if (options.minSpeakersExpected) body.speaker_options.min_speakers_expected = options.minSpeakersExpected
        if (options.maxSpeakersExpected) body.speaker_options.max_speakers_expected = options.maxSpeakersExpected
      }
      if (options?.language) body.language_code = options.language

      const txRes = await api("/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const transcriptId = txRes.id

      // 3. Poll for completion
      let statusData: any
      while (true) {
        statusData = await api(`/transcript/${transcriptId}`)
        if (statusData.status === "completed" || statusData.status === "error") {
          break
        }
        await new Promise(resolve => setTimeout(resolve, pollInterval))
      }

      if (statusData.status === "error") {
        throw new Error(`AssemblyAI transcription failed: ${statusData.error}`)
      }

      // 4. Map to Granary model
      const seenSpeakers = new Set<string>()
      const segments = (statusData.utterances || []).map((u: any, index: number) => {
        seenSpeakers.add(u.speaker)
        return {
          id: `${meetingId}-${u.speaker}-${index + 1}`,
          speakerId: u.speaker,
          startMs: u.start,
          endMs: u.end,
          text: u.text,
        }
      })

      const speakers = Array.from(seenSpeakers).map(speaker => ({
        id: speaker,
        label: `Speaker ${speaker}`,
        source: "AssemblyAI",
      }))

      return { speakers, segments }
    },
  }
}
