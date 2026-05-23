import { copyFile } from "node:fs/promises"
import { join } from "node:path"

import type { MeetingMediaKind } from "../storage/meeting-media"

export async function finalizeCapturedMeeting(input: {
  meetingPath: string
  mediaKind: MeetingMediaKind
}): Promise<{ originalMediaPath: string; sourcePath: string }> {
  const capture = await Bun.file(join(input.meetingPath, "capture.json")).json() as {
    outputPath: string
  }

  const extension = input.mediaKind === "video" ? ".mp4" : ".wav"
  const originalRelative = `media/original${extension}`
  const originalPath = join(input.meetingPath, originalRelative)
  await copyFile(capture.outputPath, originalPath)
  return { originalMediaPath: originalRelative, sourcePath: capture.outputPath }
}
