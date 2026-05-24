export function buildChatPrompt(input: {
  question: string
  transcriptRows: Array<{ speakerId: string; startMs: number; text: string; signalIds: string[] }>
  socialSignals: Array<{ id: string; signal: string }>
}): string {
  const signalById = new Map(input.socialSignals.map((signal) => [signal.id, signal.signal]))
  const context = input.transcriptRows
    .map((row) => {
      const badges = row.signalIds.map((id) => signalById.get(id)).filter(Boolean).map((signal) => `[${signal}]`).join(" ")
      const badgesSuffix = badges ? ` ${badges}` : ""
      return `${formatTime(row.startMs)} ${row.speakerId}: ${row.text}${badgesSuffix}`
    })
    .join("\n")

  return `Answer the user's meeting question using the context below. Always cite timestamps and keep social-signal interpretations cautious.

Context:
${context}

Question: ${input.question}`
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
