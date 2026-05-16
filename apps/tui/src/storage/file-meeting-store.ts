import { copyFile, mkdir } from "node:fs/promises"
import { basename, extname, join } from "node:path"

export type MeetingIndex = {
  id: string
  title: string
  status: "imported" | "processing" | "processed" | "failed"
  sourceMediaPath: string
  localPath: string
  createdAt: string
  updatedAt: string
  speakers: unknown[]
}

export class FileMeetingStore {
  constructor(private readonly rootPath: string) {}

  async importMedia(sourceMediaPath: string, options: { id: string; title: string }): Promise<MeetingIndex> {
    const meetingPath = join(this.rootPath, options.id)
    const mediaPath = join(meetingPath, "media")
    await mkdir(mediaPath, { recursive: true })

    const originalPath = join(mediaPath, `original${extname(sourceMediaPath)}`)
    await copyFile(sourceMediaPath, originalPath)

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
    }

    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify(meeting, null, 2))
    return meeting
  }
}
