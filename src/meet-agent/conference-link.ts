const CONFERENCE_PATTERNS = [
  /https:\/\/meet\.google\.com\/[\w-]+/,
  /https:\/\/[\w.-]*zoom\.us\/(?:j|my)\/[0-9?&=A-Za-z-]+/,
  /https:\/\/teams\.microsoft\.com\/l\/meetup-join\/[^\s]+/,
  /https:\/\/[\w.-]+\.webex\.com\/[^\s]+/,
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
