import { join } from "node:path"

export async function renameSpeakerAcrossArtifacts(input: {
  meetingPath: string
  speakerId: string
  label: string
}): Promise<void> {
  const meetingPath = join(input.meetingPath, "meeting.json")
  const meeting = await Bun.file(meetingPath).json() as {
    speakers?: Array<{ id: string; label: string; source?: string }>
  }

  const speakers = Array.isArray(meeting.speakers) ? meeting.speakers : []
  const existing = speakers.find((speaker) => speaker.id === input.speakerId)
  if (existing) {
    existing.label = input.label
    existing.source = "user"
  } else {
    speakers.push({ id: input.speakerId, label: input.label, source: "user" })
  }
  meeting.speakers = speakers
  await Bun.write(meetingPath, JSON.stringify({ ...meeting, updatedAt: new Date().toISOString() }, null, 2))

  const transcriptPath = join(input.meetingPath, "analysis", "transcript.normalized.json")
  if (await Bun.file(transcriptPath).exists()) {
    const transcript = await Bun.file(transcriptPath).json() as {
      speakers: Array<{ id: string; label: string; source?: string }>
      segments: Array<{ speakerId: string }>
    }
    for (const speaker of transcript.speakers) {
      if (speaker.id === input.speakerId) {
        speaker.label = input.label
        speaker.source = "user"
      }
    }
    await Bun.write(transcriptPath, JSON.stringify(transcript, null, 2))
  }

  const timelinePath = join(input.meetingPath, "analysis", "timeline.json")
  if (await Bun.file(timelinePath).exists()) {
    const timeline = await Bun.file(timelinePath).json() as {
      events: Array<{ speakerId?: string }>
    }
    for (const event of timeline.events) {
      if (event.speakerId === input.speakerId) {
        // speaker id stays stable; label lives on meeting/transcript speakers list
      }
    }
    await Bun.write(timelinePath, JSON.stringify(timeline, null, 2))
  }
}
