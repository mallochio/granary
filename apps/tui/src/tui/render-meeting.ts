export type RenderMeetingInput = {
  title: string
  transcriptRows: Array<{ speakerId: string; startMs: number; text: string; signalIds: string[] }>
  socialSignals: Array<{ id: string; signal: string }>
  notes?: string
}

export function renderMeetingText(input: RenderMeetingInput): string {
  const signalById = new Map(input.socialSignals.map((signal) => [signal.id, signal]))
  const rows = input.transcriptRows.map((row) => {
    const badges = row.signalIds
      .map((id) => signalById.get(id)?.signal)
      .filter(Boolean)
      .map((signal) => `[${signal}]`)
      .join(" ")
    return `${formatTime(row.startMs)} ${row.speakerId} ${row.text}${badges ? ` ${badges}` : ""}`
  })

  return [input.title, ...rows, input.notes].filter(Boolean).join("\n")
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
