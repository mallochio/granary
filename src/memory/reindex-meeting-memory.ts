import { join } from "node:path"

import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { SpeakerTranscript } from "../domain/transcript"
import { artifactPaths } from "../pipeline/process-stage-artifacts"
import { extractMemoryDocuments } from "./index-meeting-memory"
import type { MeetingMemoryStore } from "./memory-store"

export type ReindexMeetingMemoryResult = {
  reindexed: boolean
  documentCount?: number
  reason?: "not_processed" | "missing_transcript"
}

export async function reindexMeetingMemory(input: {
  meetingPath: string
  memoryStore: MeetingMemoryStore
}): Promise<ReindexMeetingMemoryResult> {
  const meeting = await Bun.file(join(input.meetingPath, "meeting.json")).json() as {
    id: string
    title: string
    status: string
    durationMs?: number
  }

  const paths = artifactPaths(input.meetingPath)
  const notesExist = await Bun.file(paths.notesPath).exists()
  const wasProcessed = meeting.status === "processed" || notesExist
  if (!wasProcessed) {
    return { reindexed: false, reason: "not_processed" }
  }

  if (!(await Bun.file(paths.transcriptPath).exists())) {
    return { reindexed: false, reason: "missing_transcript" }
  }

  const transcript = await Bun.file(paths.transcriptPath).json() as SpeakerTranscript
  let signals: NormalizedSocialSignal[] = []
  if (await Bun.file(paths.socialPath).exists()) {
    const social = await Bun.file(paths.socialPath).json() as { signals?: NormalizedSocialSignal[] }
    signals = social.signals ?? []
  }

  const notes = notesExist ? await Bun.file(paths.notesPath).text() : undefined

  await input.memoryStore.upsertMeeting({
    id: meeting.id,
    title: meeting.title,
    status: "processed",
    durationMs: meeting.durationMs,
  })

  const documents = extractMemoryDocuments({
    meetingId: meeting.id,
    meetingTitle: meeting.title,
    transcript,
    socialSignals: signals,
    notes,
  })

  await input.memoryStore.upsertDocuments(documents)
  return { reindexed: true, documentCount: documents.length }
}
