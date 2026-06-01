import { describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildAgenda, loadMeetingProcessingByEventId } from "./agenda"

const SAMPLE_ICS = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:evt-team-sync
SUMMARY:Team sync
DTSTART:20260601T110000Z
DTEND:20260601T120000Z
LOCATION:https://meet.google.com/abc-defg-hij
END:VEVENT
BEGIN:VEVENT
UID:evt-standup
SUMMARY:Standup
DTSTART:20260601T140000Z
DTEND:20260601T143000Z
LOCATION:https://meet.google.com/xyz-uvwx-rst
END:VEVENT
END:VCALENDAR
`

async function writeMeeting(
  granaryHome: string,
  input: {
    id: string
    title: string
    status: "imported" | "processing" | "processed" | "failed"
    calendarEventId?: string
    updatedAt: string
  },
) {
  const meetingPath = join(granaryHome, "meetings", input.id)
  await mkdir(join(meetingPath, "media"), { recursive: true })
  await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
    id: input.id,
    title: input.title,
    status: input.status,
    sourceMediaPath: "capture",
    localPath: meetingPath,
    createdAt: input.updatedAt,
    updatedAt: input.updatedAt,
    speakers: [],
    media: { kind: "audio", originalPath: "media/original.wav" },
    calendarEventId: input.calendarEventId,
  }, null, 2))
}

describe("loadMeetingProcessingByEventId", () => {
  test("maps recent meetings by calendarEventId using the latest update", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-agenda-"))
    const now = new Date("2026-06-01T10:00:00Z")
    try {
      await writeMeeting(dir, {
        id: "m-old",
        title: "Team sync",
        status: "imported",
        calendarEventId: "evt-team-sync",
        updatedAt: "2026-05-25T10:00:00.000Z",
      })
      await writeMeeting(dir, {
        id: "m-new",
        title: "Team sync",
        status: "processing",
        calendarEventId: "evt-team-sync",
        updatedAt: "2026-06-01T09:30:00.000Z",
      })
      await writeMeeting(dir, {
        id: "m-failed",
        title: "Standup",
        status: "failed",
        calendarEventId: "evt-standup",
        updatedAt: "2026-06-01T08:00:00.000Z",
      })
      await writeMeeting(dir, {
        id: "m-adhoc",
        title: "Ad hoc",
        status: "imported",
        updatedAt: "2026-06-01T08:30:00.000Z",
      })

      const statuses = await loadMeetingProcessingByEventId(dir, now)
      expect(statuses.get("evt-team-sync")).toBe("processing")
      expect(statuses.get("evt-standup")).toBe("failed")
      expect(statuses.has("m-adhoc")).toBe(false)
    } finally {
      await rm(dir, { recursive: true })
    }
  })
})

describe("buildAgenda", () => {
  test("includes processingStatus on agenda events from linked meetings", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-agenda-"))
    const now = new Date("2026-06-01T10:00:00Z")
    const icsPath = join(dir, "calendar.ics")
    try {
      await Bun.write(icsPath, SAMPLE_ICS)
      await Bun.write(join(dir, "config.json"), JSON.stringify({
        daemon: { calendarIcsUrl: `file://${icsPath}` },
      }))
      await writeMeeting(dir, {
        id: "m1",
        title: "Team sync",
        status: "processing",
        calendarEventId: "evt-team-sync",
        updatedAt: "2026-06-01T09:45:00.000Z",
      })
      await writeMeeting(dir, {
        id: "m2",
        title: "Standup",
        status: "failed",
        calendarEventId: "evt-standup",
        updatedAt: "2026-06-01T09:00:00.000Z",
      })

      const agenda = await buildAgenda({ granaryHome: dir, now })
      const teamSync = agenda.events.find((event) => event.id === "evt-team-sync")
      const standup = agenda.events.find((event) => event.id === "evt-standup")

      expect(teamSync?.processingStatus).toBe("processing")
      expect(standup?.processingStatus).toBe("failed")
    } finally {
      await rm(dir, { recursive: true })
    }
  })

  test("omits processingStatus when no linked meeting exists", async () => {
    const dir = await mkdtemp(join(tmpdir(), "granary-agenda-"))
    const now = new Date("2026-06-01T10:00:00Z")
    const icsPath = join(dir, "calendar.ics")
    try {
      await Bun.write(icsPath, SAMPLE_ICS)
      await Bun.write(join(dir, "config.json"), JSON.stringify({
        daemon: { calendarIcsUrl: `file://${icsPath}` },
      }))

      const agenda = await buildAgenda({ granaryHome: dir, now })
      expect(agenda.events[0]?.processingStatus).toBeUndefined()
    } finally {
      await rm(dir, { recursive: true })
    }
  })
})
