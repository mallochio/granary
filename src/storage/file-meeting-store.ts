import { copyFile, mkdir, readdir } from "node:fs/promises"
import { basename, join } from "node:path"

import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { MeetingTimeline } from "../domain/timeline"
import type { FfprobeRunner } from "../utils/ffprobe-runner"
import { type MeetingMedia, inferMeetingMedia } from "./meeting-media"

export type MeetingIndex = {
  id: string
  title: string
  status: "imported" | "processing" | "processed" | "failed"
  sourceMediaPath: string
  localPath: string
  createdAt: string
  updatedAt: string
  speakers: unknown[]
  media: MeetingMedia
  calendarEventId?: string
  attendees?: string[]
  durationMs?: number
  socialAnalysisPartial?: boolean
  lastError?: { message: string; stage: string }
}

export type MeetingArtifacts = {
  timeline: MeetingTimeline
  social: { signals: NormalizedSocialSignal[] }
  notes: string
}

export class FileMeetingStore {
  constructor(
    private readonly rootPath: string,
    private readonly probeMedia?: FfprobeRunner,
  ) {}

  async importMedia(sourceMediaPath: string, options: { id: string; title: string; attendees?: string[] }): Promise<MeetingIndex> {
    const meetingPath = join(this.rootPath, options.id)
    const mediaPath = join(meetingPath, "media")
    await mkdir(mediaPath, { recursive: true })

    const media = inferMeetingMedia(sourceMediaPath)
    const originalPath = join(meetingPath, media.originalPath)
    await copyFile(sourceMediaPath, originalPath)

    let durationMs: number | undefined
    let _formatName: string | undefined
    if (this.probeMedia) {
      try {
        const probe = await this.probeMedia(originalPath)
        durationMs = probe.durationMs
        _formatName = probe.formatName
      } catch {
        // ffprobe optional at import time
      }
    }

    const now = new Date().toISOString()
    const meeting: MeetingIndex = {
      id: options.id,
      title: options.title || basename(sourceMediaPath),
      status: "imported",
      sourceMediaPath,
      localPath: meetingPath,
      createdAt: now,
      updatedAt: now,
      speakers: [],
      media,
      durationMs,
      attendees: options.attendees,
    }

    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify(meeting, null, 2))
    return meeting
  }

  async loadMeeting(id: string): Promise<MeetingIndex> {
    return Bun.file(join(this.rootPath, id, "meeting.json")).json() as Promise<MeetingIndex>
  }

  async loadMeetingArtifacts(id: string): Promise<MeetingArtifacts> {
    const analysisPath = join(this.rootPath, id, "analysis")
    return {
      timeline: (await Bun.file(join(analysisPath, "timeline.json")).json()) as MeetingArtifacts["timeline"],
      social: (await Bun.file(join(analysisPath, "social.normalized.json")).json()) as MeetingArtifacts["social"],
      notes: await Bun.file(join(analysisPath, "notes.md")).text(),
    }
  }

  async listMeetings(): Promise<MeetingIndex[]> {
    const entries = await readdir(this.rootPath, { withFileTypes: true }).catch(() => [])
    const meetings = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory())
        .map(async (entry) => this.loadMeeting(entry.name)),
    )
    return meetings.sort((a, b) => a.title.localeCompare(b.title))
  }
}
