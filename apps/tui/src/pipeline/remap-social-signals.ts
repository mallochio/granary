export function remapClipSignalsToMeeting(input: {
  clipId: string
  speakerId: string
  sourceStartMs: number
  signals: Array<{ signal: string; startMs: number; endMs: number; probability: string; rationale?: string }>
}) {
  return input.signals.map((signal) => {
    const meetingStartMs = input.sourceStartMs + signal.startMs
    const meetingEndMs = input.sourceStartMs + signal.endMs
    return {
      id: `${input.clipId}_${formatMs(meetingStartMs)}_${formatMs(meetingEndMs)}_${signal.signal}`,
      sourceClipId: input.clipId,
      signal: signal.signal,
      meetingStartMs,
      meetingEndMs,
      probability: signal.probability,
      ...(signal.rationale ? { rationale: signal.rationale } : {}),
      attribution: { type: "single_speaker_clip", speakerId: input.speakerId, confidence: 1 },
    }
  })
}

function formatMs(ms: number): string {
  return ms.toString().padStart(9, "0")
}
