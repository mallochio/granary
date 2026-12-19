import { parseAttendeeNames } from "../meet-agent/calendar-source"

export type IcsMeetingMetadata = {
  title: string
  attendees: string[]
}

export function parseIcsMeetingMetadata(icsText: string): IcsMeetingMetadata {
  const titleMatch = icsText.match(/^SUMMARY:(.+)$/m)
  const attendees = parseAttendeeNames(icsText)

  return {
    title: titleMatch?.[1]?.trim() ?? "Imported meeting",
    attendees,
  }
}
