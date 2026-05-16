export type ProviderUtterance = { speaker: string; start: number; end: number; text: string }

export function normalizeSpeakerTranscript(utterances: ProviderUtterance[]) {
  const speakers = new Map<string, { id: string; label: string; source: "diarization" }>()

  const segments = utterances.map((utterance) => {
    const speakerId = `speaker_${utterance.speaker.toLowerCase()}`
    if (!speakers.has(speakerId)) {
      speakers.set(speakerId, { id: speakerId, label: `Speaker ${utterance.speaker}`, source: "diarization" })
    }
    const startMs = Math.round(utterance.start * 1000)
    const endMs = Math.round(utterance.end * 1000)
    return { id: `t_${formatMs(startMs)}_${formatMs(endMs)}`, speakerId, startMs, endMs, text: utterance.text }
  })

  return { speakers: [...speakers.values()], segments }
}

function formatMs(ms: number): string {
  return ms.toString().padStart(9, "0")
}
