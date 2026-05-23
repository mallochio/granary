export type CalendarEvent = {
  id: string
  title: string
  startAt: Date
  endAt: Date
}

export function parseCalendarEvents(icsText: string): CalendarEvent[] {
  const events: CalendarEvent[] = []
  const blocks = icsText.split("BEGIN:VEVENT")

  for (const block of blocks.slice(1)) {
    const summary = block.match(/^SUMMARY:(.+)$/m)?.[1]?.trim()
    const uid = block.match(/^UID:(.+)$/m)?.[1]?.trim() ?? crypto.randomUUID()
    const start = block.match(/^DTSTART[^:]*:(.+)$/m)?.[1]?.trim()
    const end = block.match(/^DTEND[^:]*:(.+)$/m)?.[1]?.trim()
    if (!summary || !start || !end) continue

    events.push({
      id: uid,
      title: summary,
      startAt: parseIcsDate(start),
      endAt: parseIcsDate(end),
    })
  }

  return events
}

export function upcomingMeetings(events: CalendarEvent[], now: Date, withinMs = 60 * 60_000): CalendarEvent[] {
  const horizon = now.getTime() + withinMs
  return events
    .filter((event) => event.startAt.getTime() >= now.getTime() && event.startAt.getTime() <= horizon)
    .sort((left, right) => left.startAt.getTime() - right.startAt.getTime())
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
  return new Date(value)
}
