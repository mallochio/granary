import { join } from "node:path"

import type { TranscriptSpeaker } from "../domain/transcript"

export async function updateMeetingIndex(
  meetingRootPath: string,
  patch: Record<string, unknown> & { clearLastError?: boolean },
): Promise<void> {
  const meetingPath = join(meetingRootPath, "meeting.json")
  const meeting = await Bun.file(meetingPath).json() as Record<string, unknown>
  const { clearLastError, ...rest } = patch
  const update: Record<string, unknown> = {
    ...meeting,
    ...rest,
    updatedAt: new Date().toISOString(),
  }
  if (clearLastError) update.lastError = undefined
  await Bun.write(meetingPath, JSON.stringify(update, null, 2))
}

export function mergeSpeakersFromTranscript(
  existing: Array<{ id: string; label: string; source?: string }>,
  transcriptSpeakers: TranscriptSpeaker[],
): Array<{ id: string; label: string; source: string }> {
  const byId = new Map(existing.map((speaker) => [speaker.id, speaker]))
  for (const speaker of transcriptSpeakers) {
    const current = byId.get(speaker.id)
    if (current?.source === "user") {
      byId.set(speaker.id, { ...current, label: current.label })
      continue
    }
    byId.set(speaker.id, {
      id: speaker.id,
      label: speaker.label,
      source: speaker.source ?? "diarization",
    })
  }
  return [...byId.values()]
}
