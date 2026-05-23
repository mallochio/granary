export type IcsMeetingMetadata = {
  title: string
  attendees: string[]
}

export function parseIcsMeetingMetadata(icsText: string): IcsMeetingMetadata {
  const titleMatch = icsText.match(/^SUMMARY:(.+)$/m)
  const attendees = [...icsText.matchAll(/^ATTENDEE;CN=([^:;]+):/gm)].map((match) => match[1].trim())

  return {
    title: titleMatch?.[1]?.trim() ?? "Imported meeting",
    attendees,
  }
}
