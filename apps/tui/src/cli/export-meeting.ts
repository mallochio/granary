import { join } from "node:path"

export async function exportMeetingBundle(input: {
  meetingPath: string
  outputPath: string
}): Promise<void> {
  const meeting = await Bun.file(join(input.meetingPath, "meeting.json")).json() as { title: string }
  const notes = await Bun.file(join(input.meetingPath, "analysis", "notes.md")).text().catch(() => "")
  const transcript = await Bun.file(join(input.meetingPath, "analysis", "transcript.normalized.json")).json().catch(() => ({ segments: [] })) as {
    segments: Array<{ startMs: number; speakerId: string; text: string }>
  }

  const transcriptText = transcript.segments
    .map((segment) => `[${formatTime(segment.startMs)}] ${segment.speakerId}: ${segment.text}`)
    .join("\n")

  const bundle = `# ${meeting.title}\n\n## Notes\n${notes}\n\n## Transcript\n${transcriptText}\n`
  await Bun.write(input.outputPath, bundle)
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
