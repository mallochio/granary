import type { SpeakerTranscript } from "../../domain/transcript"

export type MistralTranscriptionSegment = {
  text?: string
  start?: number
  end?: number
  speaker_id?: string
  speaker?: string
}

export type MistralTranscriptionResponse = {
  text?: string
  segments?: MistralTranscriptionSegment[]
}

export function mapMistralTranscriptionToSpeakerTranscript(
  response: MistralTranscriptionResponse,
): SpeakerTranscript {
  const rawSegments = response.segments ?? []
  if (rawSegments.length === 0) {
    const text = response.text?.trim()
    if (!text) {
      return { speakers: [], segments: [] }
    }
    return {
      speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
      segments: [{
        id: "t_000000000_000000000",
        speakerId: "speaker_a",
        startMs: 0,
        endMs: 0,
        text,
      }],
    }
  }

  const speakerIdsByKey = new Map<string, string>()
  let nextSpeakerIndex = 0

  function resolveSpeakerId(raw: string): string {
    const key = raw.trim() || "unknown"
    const existing = speakerIdsByKey.get(key)
    if (existing) return existing

    const letter = String.fromCharCode(97 + nextSpeakerIndex)
    nextSpeakerIndex += 1
    const speakerId = `speaker_${letter}`
    speakerIdsByKey.set(key, speakerId)
    return speakerId
  }

  const segments = rawSegments
    .map((segment, index) => {
      const speakerKey = segment.speaker_id ?? segment.speaker ?? "unknown"
      const startMs = toMilliseconds(segment.start ?? 0)
      const endMs = toMilliseconds(segment.end ?? segment.start ?? 0)
      const text = segment.text?.trim() ?? ""
      return {
        id: `t_${formatMs(startMs)}_${formatMs(endMs)}_${index}`,
        speakerId: resolveSpeakerId(String(speakerKey)),
        startMs,
        endMs: Math.max(endMs, startMs),
        text,
      }
    })
    .filter((segment) => segment.text.length > 0)

  const speakers = [...speakerIdsByKey.entries()].map(([key, id], index) => ({
    id,
    label: formatSpeakerLabel(key, index),
    source: "diarization" as const,
  }))

  return { speakers, segments }
}

function toMilliseconds(value: number): number {
  if (value > 10_000) return Math.round(value)
  return Math.round(value * 1000)
}

function formatMs(ms: number): string {
  return ms.toString().padStart(9, "0")
}

// Voxtral 2 numbered speakers from speaker_0, Voxtral 3 from speaker_1
// (https://docs.mistral.ai/studio/audio/speech-to-text/diarize-speakers), so number
// generic labels by order of first appearance instead of trusting the suffix.
function formatSpeakerLabel(key: string, index: number): string {
  const normalized = key.replace(/^speaker[_-]?/i, "").trim()
  if (/^\d+$/.test(normalized)) {
    return `Speaker ${index + 1}`
  }
  return `Speaker ${key}`
}
