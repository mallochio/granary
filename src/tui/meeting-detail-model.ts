export type MeetingDetailModel = {
  title: string
  status: string
  duration: string
  speakers: string[]
  transcriptRows: Array<{
    speaker: string
    startMs: number
    text: string
    badges: string[]
  }>
  notes?: string
  error?: { message: string; stage: string }
}

export function createMeetingDetailModel(input: {
  meeting: {
    id: string
    title: string
    status: string
    durationMs?: number
    speakers: Array<{ id: string; label: string; source: string }>
    lastError?: { message: string; stage: string }
  }
  transcript: {
    segments: Array<{ id: string; speakerId: string; startMs: number; endMs: number; text: string }>
  } | null
  socialSignals?: Array<{ id: string; signal: string; startMs: number; endMs: number }> | null
  notes?: string | null
}): MeetingDetailModel {
  const speakerById = new Map(input.meeting.speakers.map(s => [s.id, s.label]))

  const transcriptRows = input.transcript?.segments.map(segment => {
    const badges = (input.socialSignals ?? [])
      .filter(signal => signal.startMs <= segment.endMs && signal.endMs >= segment.startMs)
      .map(signal => signal.signal)
    return {
      speaker: speakerById.get(segment.speakerId) ?? segment.speakerId,
      startMs: segment.startMs,
      text: segment.text,
      badges,
    }
  }) ?? []

  return {
    title: input.meeting.title,
    status: input.meeting.status,
    duration: formatDuration(input.meeting.durationMs ?? 0),
    speakers: input.meeting.speakers.map(s => s.label),
    transcriptRows,
    notes: input.notes ?? undefined,
    error: input.meeting.lastError,
  }
}

function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60
  return `${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`
}
