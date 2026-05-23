const CONFERENCE_PATTERNS = [
  /https:\/\/meet\.google\.com\/[\w-]+/i,
  /https:\/\/[\w.-]*zoom\.us\/(?:j|my)\/[\d?&=\w-]+/i,
  /https:\/\/teams\.microsoft\.com\/l\/meetup-join\/[^\s]+/i,
  /https:\/\/[\w.-]+\.webex\.com\/[^\s]+/i,
]

export function findConferenceUrl(text: string): string | undefined {
  for (const pattern of CONFERENCE_PATTERNS) {
    const match = text.match(pattern)
    if (match) return match[0]
  }
  return undefined
}

export function isConferenceEvent(fields: { summary: string; location?: string; description?: string }): boolean {
  const blob = `${fields.summary}\n${fields.location ?? ""}\n${fields.description ?? ""}`
  return findConferenceUrl(blob) !== undefined
}
