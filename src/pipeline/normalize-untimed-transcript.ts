import type { SpeakerTranscript } from "../domain/transcript"

export function applyAudioDurationToUntimedTranscript(
  transcript: SpeakerTranscript,
  durationMs: number,
): SpeakerTranscript {
  if (durationMs <= 0 || transcript.segments.length === 0) return transcript

  const maxEndMs = transcript.segments.reduce((max, segment) => Math.max(max, segment.endMs), 0)
  if (maxEndMs > 0) return transcript

  if (transcript.segments.length === 1) {
    const [segment] = transcript.segments
    return {
      ...transcript,
      segments: [{ ...segment, startMs: 0, endMs: durationMs }],
    }
  }

  return transcript
}
