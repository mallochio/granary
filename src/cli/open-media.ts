import { join } from "node:path"

import type { MeetingMedia } from "../storage/meeting-media"

export function buildOpenMediaCommand(input: {
  meetingPath: string
  media: MeetingMedia
  atMs?: number
  platform: NodeJS.Platform
}): string[] {
  const mediaPath = join(input.meetingPath, input.media.originalPath)
  const offset = formatFfplayTimestamp(input.atMs ?? 0)

  if (input.platform === "darwin") {
    return input.atMs
      ? ["open", "-a", "QuickTime Player", mediaPath, "--args", `-t ${offset}`]
      : ["open", mediaPath]
  }

  return ["ffplay", "-autoexit", "-ss", offset, mediaPath]
}

function formatFfplayTimestamp(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`
}
