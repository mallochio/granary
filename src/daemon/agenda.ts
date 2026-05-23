import { loadGranaryConfig } from "../config/granary-config"
import type { CalendarEvent } from "../meet-agent/calendar-source"
import { fetchCalendarIcs, parseCalendarEvents, upcomingMeetings } from "../meet-agent/calendar-source"
import type { EventDecision } from "./daemon-state"
import { readDaemonState } from "./daemon-state"

export type AgendaEvent = {
  id: string
  title: string
  startAt: string
  endAt: string
  startsInMs: number
  status: EventDecision
  conferenceUrl?: string
  snoozeUntil?: string
}

export type AgendaResponse = {
  recording?: { meetingId: string; title: string; eventId?: string }
  events: AgendaEvent[]
}

export async function buildAgenda(input: {
  granaryHome: string
  now?: Date
  recording?: { meetingId: string; title: string; eventId?: string }
}): Promise<AgendaResponse> {
  const now = input.now ?? new Date()
  const config = await loadGranaryConfig(input.granaryHome)
  const icsUrl = config.daemon?.calendarIcsUrl as string | undefined
  const horizonMs = (Number(config.daemon?.agendaHorizonHours) || 24) * 60 * 60_000
  const state = await readDaemonState(input.granaryHome)
  let calendarEvents: CalendarEvent[] = []

  if (icsUrl) {
    try {
      const ics = await fetchCalendarIcs(icsUrl)
      calendarEvents = upcomingMeetings(parseCalendarEvents(ics), now, horizonMs)
    } catch {
      calendarEvents = []
    }
  }

  const events: AgendaEvent[] = calendarEvents.slice(0, 8).map((event) => {
    const eventState = state.events[event.id]
    return {
      id: event.id,
      title: event.title,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      startsInMs: event.startAt.getTime() - now.getTime(),
      status: eventState?.status ?? "pending",
      conferenceUrl: event.conferenceUrl,
      snoozeUntil: eventState?.snoozeUntil,
    }
  })

  return {
    recording: input.recording,
    events,
  }
}

export function findCalendarEventById(events: CalendarEvent[], eventId: string): CalendarEvent | undefined {
  return events.find((event) => event.id === eventId)
}

export async function loadConferenceEvents(granaryHome: string, now = new Date()): Promise<CalendarEvent[]> {
  const config = await loadGranaryConfig(granaryHome)
  const icsUrl = config.daemon?.calendarIcsUrl as string | undefined
  if (!icsUrl) return []
  const horizonMs = (Number(config.daemon?.agendaHorizonHours) || 24) * 60 * 60_000
  const ics = await fetchCalendarIcs(icsUrl)
  return upcomingMeetings(parseCalendarEvents(ics), now, horizonMs)
}
