import { findConferenceUrl, isConferenceEvent } from "./conference-link"

export type CalendarEvent = {
  id: string
  title: string
  startAt: Date
  endAt: Date
  location?: string
  description?: string
  conferenceUrl?: string
  attendees?: string[]
}

export function parseCalendarEvents(icsText: string): CalendarEvent[] {
  const events: CalendarEvent[] = []
  const blocks = icsText.split("BEGIN:VEVENT")

  for (const block of blocks.slice(1)) {
    const summary = unescapeIcs(block.match(/^SUMMARY:(.+)$/m)?.[1]?.trim() ?? "")
    const uid = block.match(/^UID:(.+)$/m)?.[1]?.trim() ?? crypto.randomUUID()
    const start = block.match(/^DTSTART[^:]*:(.+)$/m)?.[1]?.trim()
    const end = block.match(/^DTEND[^:]*:(.+)$/m)?.[1]?.trim()
    const location = unescapeIcs(block.match(/^LOCATION:(.+)$/m)?.[1]?.trim() ?? "")
    const description = unescapeIcs(foldIcsField(block, "DESCRIPTION"))
    if (!summary || !start || !end) continue
    if (!isConferenceEvent({ summary, location, description })) continue

    const blob = `${summary}\n${location}\n${description}`
    events.push({
      id: uid,
      title: summary,
      startAt: parseIcsDate(start),
      endAt: parseIcsDate(end),
      location: location || undefined,
      description: description || undefined,
      conferenceUrl: findConferenceUrl(blob),
      attendees: parseAttendeeNames(block),
    })
  }

  return events
}

/** Display names (CN) of ATTENDEE and ORGANIZER lines, deduplicated. */
export function parseAttendeeNames(icsText: string): string[] {
  const names = [...icsText.matchAll(/^(?:ATTENDEE|ORGANIZER)[^:\n]*?;CN=(?:"([^"]+)"|([^;:\n]+))/gm)]
    .map((match) => unescapeIcs((match[1] ?? match[2]).trim()))
    .filter(Boolean)
  return [...new Set(names)]
}

export function upcomingMeetings(events: CalendarEvent[], now: Date, withinMs = 24 * 60 * 60_000): CalendarEvent[] {
  const horizon = now.getTime() + withinMs
  return events
    .filter((event) => event.endAt.getTime() > now.getTime() && event.startAt.getTime() <= horizon)
    .sort((left, right) => left.startAt.getTime() - right.startAt.getTime())
}

function foldIcsField(block: string, name: string): string {
  const lines = block.split("\n")
  const parts: string[] = []
  for (const line of lines) {
    if (line.startsWith(`${name}:`)) {
      parts.push(line.slice(name.length + 1))
      continue
    }
    if (parts.length > 0 && (line.startsWith(" ") || line.startsWith("\t"))) {
      parts[parts.length - 1] += line.slice(1)
    }
  }
  return parts.join("").trim()
}

function unescapeIcs(value: string): string {
  return value.replace(/\\n/g, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";")
}

function parseIcsDate(value: string): Date {
  if (value.endsWith("Z") && value.length === 16) {
    const year = Number(value.slice(0, 4))
    const month = Number(value.slice(4, 6)) - 1
    const day = Number(value.slice(6, 8))
    const hour = Number(value.slice(9, 11))
    const minute = Number(value.slice(11, 13))
    const second = Number(value.slice(13, 15))
    return new Date(Date.UTC(year, month, day, hour, minute, second))
  }
  if (value.length === 15 && value.includes("T")) {
    const year = Number(value.slice(0, 4))
    const month = Number(value.slice(4, 6)) - 1
    const day = Number(value.slice(6, 8))
    const hour = Number(value.slice(9, 11))
    const minute = Number(value.slice(11, 13))
    const second = Number(value.slice(13, 15))
    return new Date(year, month, day, hour, minute, second)
  }
  if (value.length === 8) {
    const year = Number(value.slice(0, 4))
    const month = Number(value.slice(4, 6)) - 1
    const day = Number(value.slice(6, 8))
    return new Date(year, month, day)
  }
  return new Date(value)
}

export async function fetchCalendarIcs(url: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const response = await fetchImpl(url)
  if (!response.ok) throw new Error(`Calendar fetch failed: ${response.status}`)
  return response.text()
}
