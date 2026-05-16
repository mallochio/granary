import { appendFile, mkdir, rm } from "node:fs/promises"
import { join } from "node:path"

import { buildExtractAudioCommand, buildSpeakerClipCommand } from "../utils/ffmpeg"
import { remapClipSignalsToMeeting } from "./remap-social-signals"
import { planSpeakerVideoClips } from "./segment-speaker-video"
import { synthesizeTimeline } from "./synthesize-timeline"
import { extractMemoryDocuments } from "../memory/index-meeting-memory"
import type { MeetingMemoryStore, MemorySearchResult } from "../memory/memory-store"
import { buildProductionNotesPrompt } from "./generate-notes"
import { parseStructuredNotes } from "./structured-notes"
import type { SpeakerTranscript } from "../domain/transcript"
import type { NormalizedSocialSignal, RawSocialSignal } from "../domain/social-signal"
import type { LlmCompletionInput, LlmCompletionResult } from "../extension-api/extension-registry"
import type { MeetingMedia } from "../storage/meeting-media"

export async function processMeeting(input: {
  meetingPath: string
  runCommand(command: string[]): Promise<void>
  transcriptionProvider: { transcribe(audioPath: string): Promise<SpeakerTranscript> }
  socialAnalysisProvider: { analyzeClip(clipPath: string): Promise<{ signals: RawSocialSignal[] }> }
  llmProvider: { complete(input: LlmCompletionInput): Promise<LlmCompletionResult> }
  memoryStore?: MeetingMemoryStore
}): Promise<void> {
  const analysisPath = join(input.meetingPath, "analysis")
  await mkdir(analysisPath, { recursive: true })
  const logPath = join(analysisPath, "processing-log.jsonl")

  let currentStage = "importing"

  async function logStage(stage: string, status: "started" | "completed" | "failed", details?: Record<string, unknown>) {
    const entry = { stage, status, timestamp: new Date().toISOString(), ...details }
    await appendFile(logPath, `${JSON.stringify(entry)}\n`)
  }

  try {
    currentStage = "processing"
    await updateMeetingStatus(input.meetingPath, "processing")
    await logStage("processing", "started")

    const meetingData = await Bun.file(join(input.meetingPath, "meeting.json")).json()
    const media = resolveMeetingMedia(meetingData)
    const originalMediaPath = join(input.meetingPath, media.originalPath)
    const audioPath = media.kind === "audio" ? originalMediaPath : join(input.meetingPath, "media", "audio.wav")

    if (media.kind === "video") {
      currentStage = "extracting_audio"
      await logStage("extracting_audio", "started")
      await input.runCommand(buildExtractAudioCommand(originalMediaPath, audioPath))
      await logStage("extracting_audio", "completed")
    } else {
      await logStage("extracting_audio", "completed", { skipped: true, reason: "audio_source" })
    }

    currentStage = "transcribing"
    await logStage("transcribing", "started")
    const transcript = await input.transcriptionProvider.transcribe(audioPath)
    await Bun.write(join(analysisPath, "transcript.normalized.json"), JSON.stringify(transcript, null, 2))
    await logStage("transcribing", "completed", { segmentCount: transcript.segments.length })

    currentStage = "segmenting_video"
    await logStage("segmenting_video", "started")
    const clipsPath = join(analysisPath, "clips")
    const rawSocialPath = join(analysisPath, "interhuman.raw.jsonl")
    await mkdir(clipsPath, { recursive: true })
    await rm(rawSocialPath, { force: true })
    const signals: NormalizedSocialSignal[] = []
    if (media.kind === "video") {
      const clips = planSpeakerVideoClips(transcript.segments, { mergeGapMs: 1_000, paddingMs: 2_000, minDurationMs: 1_000 })
      await logStage("segmenting_video", "completed", { clipCount: clips.length })
      for (const clip of clips) {
        const outputPath = join(clipsPath, `${clip.id}.mp4`)
        await input.runCommand(buildSpeakerClipCommand({ inputPath: originalMediaPath, outputPath, startMs: clip.sourceStartMs, endMs: clip.sourceEndMs }))

        currentStage = "analyzing_social"
        await logStage("analyzing_social", "started", { clipId: clip.id })
        const social = await input.socialAnalysisProvider.analyzeClip(outputPath)
        await appendFile(rawSocialPath, `${JSON.stringify({ clipId: clip.id, clipPath: outputPath, response: social })}\n`)
        signals.push(...remapClipSignalsToMeeting({
          clipId: clip.id,
          speakerId: clip.speakerId,
          sourceStartMs: clip.sourceStartMs,
          signals: social.signals,
        }))
        await logStage("analyzing_social", "completed", { clipId: clip.id, signalCount: social.signals.length })
      }
    } else {
      await logStage("segmenting_video", "completed", { clipCount: 0, skipped: true, reason: "audio_source" })
      await logStage("analyzing_social", "completed", { skipped: true, reason: "audio_source" })
    }
    const social = { signals }
    await Bun.write(join(analysisPath, "social.normalized.json"), JSON.stringify(social, null, 2))

    currentStage = "synthesizing_timeline"
    await logStage("synthesizing_timeline", "started")
    const timeline = synthesizeTimeline({ meetingId: meetingData.id, transcript, socialSignals: signals })
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify(timeline, null, 2))
    await logStage("synthesizing_timeline", "completed", { eventCount: timeline.events.length })

    currentStage = "generating_notes"
    await logStage("generating_notes", "started")
    
    let memoryContext: MemorySearchResult[] = []
    if (input.memoryStore) {
      // Find similar recent context across all meetings using title/date keywords
      memoryContext = await input.memoryStore.search({ query: meetingData.title, limit: 5 })
    }

    const prompt = buildProductionNotesPrompt({
      meetingId: meetingData.id,
      title: meetingData.title,
      timeline,
      memory: memoryContext
    })
    
    const notes = await input.llmProvider.complete({ prompt })
    const structuredNotes = parseStructuredNotes(notes.text)
    timeline.events.push(...structuredNotes.sections.map((section, index) => ({
      id: `note_${index}_${section.kind}`,
      type: "note" as const,
      startMs: 0,
      section: section.kind === "decisions" ? "decision" as const : section.kind === "action_items" ? "action_item" as const : section.kind === "risks" ? "risk" as const : section.kind === "open_questions" ? "open_question" as const : "summary" as const,
      text: section.content,
      citationIds: []
    })))
    await Bun.write(join(analysisPath, "timeline.json"), JSON.stringify(timeline, null, 2))
    await Bun.write(join(analysisPath, "notes.md"), notes.text)
    await Bun.write(join(analysisPath, "notes.structured.json"), JSON.stringify(structuredNotes, null, 2))
    await logStage("generating_notes", "completed")

    if (input.memoryStore) {
      currentStage = "indexing_memory"
      await logStage("indexing_memory", "started")
      
      await input.memoryStore.upsertMeeting({
        id: meetingData.id,
        title: meetingData.title,
        status: "processed"
      })

      const docs = extractMemoryDocuments({
        meetingId: meetingData.id,
        transcript,
        notes: notes.text
      })
      await input.memoryStore.upsertDocuments(docs)
      await logStage("indexing_memory", "completed", { documentCount: docs.length })
    }

    await logStage("processing", "completed")
    await updateMeetingStatus(input.meetingPath, "processed")
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    await logStage(currentStage, "failed", { error: errorMessage })
    await updateMeetingStatus(input.meetingPath, "failed", { message: errorMessage, stage: currentStage })
    throw error
  }
}

function resolveMeetingMedia(meeting: { media?: MeetingMedia }): MeetingMedia {
  return meeting.media ?? { kind: "video", originalPath: "media/original.mp4" }
}

async function updateMeetingStatus(meetingRootPath: string, status: "processing" | "processed" | "failed", lastError?: { message: string; stage: string }): Promise<void> {
  const meetingPath = join(meetingRootPath, "meeting.json")
  const meeting = await Bun.file(meetingPath).json()
  const update: Record<string, unknown> = { ...meeting, status, updatedAt: new Date().toISOString() }
  if (lastError) {
    update.lastError = lastError
  }
  await Bun.write(meetingPath, JSON.stringify(update, null, 2))
}
