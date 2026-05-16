export type MeetingMediaKind = "video" | "audio"

export type MeetingMedia = {
  kind: MeetingMediaKind
  originalPath: string
}

export function inferMeetingMedia(sourcePath: string): MeetingMedia {
  const lower = sourcePath.toLowerCase()
  const kind: MeetingMediaKind = lower.endsWith(".wav") || lower.endsWith(".mp3") || lower.endsWith(".m4a") || lower.endsWith(".aac") || lower.endsWith(".flac")
    ? "audio"
    : "video"

  return {
    kind,
    originalPath: `media/original${extensionOf(sourcePath)}`,
  }
}

function extensionOf(path: string): string {
  const match = path.match(/\.[^./\\]+$/)
  return match?.[0] ?? ""
}
