import { appendFile, mkdir, rm } from "node:fs/promises"
import { join } from "node:path"

import { buildExtractAudioCommand, buildSpeakerClipCommand } from "../utils/ffmpeg"
import { planSpeakerVideoClips } from "./segment-speaker-video"
import { DEFAULT_CLIP_PLANNING_CONFIG } from "./clip-planning-config"
import { synthesizeTimeline } from "./synthesize-timeline"
import { extractMemoryDocuments } from "../memory/index-meeting-memory"
import type { MeetingMemoryStore, MemorySearchResult } from "../memory/memory-store"
import { buildProductionNotesPrompt } from "./generate-notes"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { parseStructuredNotes } from "./structured-notes"
import type { SpeakerTranscript } from "../domain/transcript"
import type { NormalizedSocialSignal, RawSocialSignal } from "../domain/social-signal"
import type { LlmCompletionInput, LlmCompletionResult } from "../extension-api/extension-registry"
import type { MeetingMedia } from "../storage/meeting-media"
import type { ProcessFromStage } from "../cli/parse-process-args"
import {
  artifactPaths,
  fileExists,
  shouldRunExtractAudio,
  shouldRunNotes,
  shouldRunSocial,
  shouldRunTimeline,
  shouldRunTranscribe,
} from "./process-stage-artifacts"
import { analyzeSocialClips } from "./analyze-social-clips"
import { mergeSpeakersFromTranscript, updateMeetingIndex } from "../storage/update-meeting-index"
import type { ClipPlanningConfig } from "./clip-planning-config"
import type { ExtensionHost } from "../extension-api/extension-host"

export async function processMeeting(input: {
  meetingPath: string
  runCommand(command: string[]): Promise<void>
  transcriptionProvider: { transcribe(audioPath: string): Promise<SpeakerTranscript> }
  socialAnalysisProvider: { analyzeClip(clipPath: string): Promise<{ signals: RawSocialSignal[] }> }
  llmProvider: { complete(input: LlmCompletionInput): Promise<LlmCompletionResult> }
  memoryStore?: MeetingMemoryStore
  extensionHost?: ExtensionHost
  from?: ProcessFromStage
  clipPlanning?: ClipPlanningConfig
  maxParallelSocialUploads?: number
}): Promise<void> {
  const from = input.from ?? "scratch"
  const clipPlanning = input.clipPlanning ?? DEFAULT_CLIP_PLANNING_CONFIG
  const analysisPath = join(input.meetingPath, "analysis")
  const paths = artifactPaths(input.meetingPath)
  await mkdir(analysisPath, { recursive: true })
  const logPath = join(analysisPath, "processing-log.jsonl")

  let currentStage = "importing"

  async function logStage(stage: string, status: "started" | "completed" | "failed", details?: Record<string, unknown>) {
    const entry = { stage, status, timestamp: new Date().toISOString(), ...details }
    await appendFile(logPath, `${JSON.stringify(entry)}\n`)
    if (input.extensionHost) {
      const meetingId = (await Bun.file(join(input.meetingPath, "meeting.json")).json() as { id: string }).id
      await input.extensionHost.emit({
        name: "meeting.processing.stage",
        meetingId,
        meetingPath: input.meetingPath,
        stage,
        status,
        details,
      })
    }
  }

  try {
    currentStage = "processing"
    await updateMeetingIndex(input.meetingPath, { status: "processing", clearLastError: true })
    await logStage("processing", "started")

    const meetingData = await Bun.file(join(input.meetingPath, "meeting.json")).json() as {
      id: string
      title: string
      speakers?: Array<{ id: string; label: string; source?: string }>
    }
    const media = resolveMeetingMedia(meetingData)
    const originalMediaPath = join(input.meetingPath, media.originalPath)
    const audioPath = media.kind === "audio" ? originalMediaPath : paths.audioPath

    const hasAudio = media.kind === "audio" || await fileExists(paths.audioPath)
    const hasTranscript = await fileExists(paths.transcriptPath)
    const hasNotes = await fileExists(paths.notesPath)
    const isVideo = media.kind === "video"

    if (shouldRunExtractAudio(from, hasAudio, isVideo)) {
      currentStage = "extracting_audio"
      await logStage("extracting_audio", "started")
      await input.runCommand(buildExtractAudioCommand(originalMediaPath, audioPath))
      await logStage("extracting_audio", "completed")
    } else {
      await logStage("extracting_audio", "completed", { skipped: true, reason: hasAudio ? "artifact_exists" : "audio_source" })
    }

    let transcript: SpeakerTranscript
    if (shouldRunTranscribe(from, hasTranscript)) {
      currentStage = "transcribing"
      await logStage("transcribing", "started")
      transcript = await input.transcriptionProvider.transcribe(audioPath)
      await Bun.write(paths.transcriptPath, JSON.stringify(transcript, null, 2))
      await logStage("transcribing", "completed", { segmentCount: transcript.segments.length })
    } else {
      transcript = await Bun.file(paths.transcriptPath).json() as SpeakerTranscript
      await logStage("transcribing", "completed", { skipped: true, segmentCount: transcript.segments.length })
    }

    const durationMs = transcript.segments.reduce((max, segment) => Math.max(max, segment.endMs), 0)
    await updateMeetingIndex(input.meetingPath, {
      speakers: mergeSpeakersFromTranscript(meetingData.speakers ?? [], transcript.speakers),
      durationMs: durationMs || undefined,
    })

    let signals: NormalizedSocialSignal[] = []
    let socialPartial = false
    if (shouldRunSocial(from, isVideo)) {
      currentStage = "segmenting_video"
      await logStage("segmenting_video", "started")
      const clipsPath = join(analysisPath, "clips")
      const rawSocialPath = join(analysisPath, "interhuman.raw.jsonl")
      await mkdir(clipsPath, { recursive: true })
      await rm(rawSocialPath, { force: true })

      const clips = planSpeakerVideoClips(transcript.segments, clipPlanning)
      await logStage("segmenting_video", "completed", { clipCount: clips.length })

      const socialResult = await analyzeSocialClips({
        clips,
        clipsPath,
        originalMediaPath,
        rawSocialPath,
        socialProvider: input.socialAnalysisProvider,
        runCommand: input.runCommand,
        buildSpeakerClipCommand: buildSpeakerClipCommand,
        maxParallelUploads: input.maxParallelSocialUploads,
        cacheDir: join(analysisPath, "social-cache"),
        logStage,
      })
      signals = socialResult.signals
      socialPartial = socialResult.partial
      if (socialPartial) {
        await updateMeetingIndex(input.meetingPath, { socialAnalysisPartial: true })
      }
    } else {
      if (await fileExists(paths.socialPath)) {
        const socialFile = await Bun.file(paths.socialPath).json() as { signals: NormalizedSocialSignal[] }
        signals = socialFile.signals
      }
      await logStage("segmenting_video", "completed", { clipCount: 0, skipped: true })
      await logStage("analyzing_social", "completed", { skipped: true })
    }

    await Bun.write(paths.socialPath, JSON.stringify({ signals }, null, 2))

    let timeline = await Bun.file(paths.timelinePath).json().catch(() => null) as Awaited<ReturnType<typeof synthesizeTimeline>> | null
    if (shouldRunTimeline(from) || !timeline) {
      currentStage = "synthesizing_timeline"
      await logStage("synthesizing_timeline", "started")
      timeline = synthesizeTimeline({ meetingId: meetingData.id, transcript, socialSignals: signals })
      await Bun.write(paths.timelinePath, JSON.stringify(timeline, null, 2))
      await logStage("synthesizing_timeline", "completed", { eventCount: timeline.events.length })
    } else {
      await logStage("synthesizing_timeline", "completed", { skipped: true, eventCount: timeline.events.length })
    }

    if (shouldRunNotes(from, hasNotes)) {
      currentStage = "generating_notes"
      await logStage("generating_notes", "started")

      let memoryContext: MemorySearchResult[] = []
      if (input.memoryStore) {
        memoryContext = await hybridMemorySearch(input.memoryStore, {
          query: `${meetingData.title} ${transcript.segments.slice(0, 3).map((segment) => segment.text).join(" ")}`,
          limit: 5,
        })
      }

      const prompt = buildProductionNotesPrompt({
        meetingId: meetingData.id,
        title: meetingData.title,
        timeline,
        memory: memoryContext,
      })

      const notes = await input.llmProvider.complete({ prompt })
      const structuredNotes = parseStructuredNotes(notes.text)
      const speechEvents = timeline.events.filter((event) => event.type !== "note")
      timeline = {
        ...timeline,
        events: [
          ...speechEvents,
          ...structuredNotes.sections.map((section, index) => ({
            id: `note_${index}_${section.kind}`,
            type: "note" as const,
            startMs: 0,
            section: section.kind === "decisions" ? "decision" as const : section.kind === "action_items" ? "action_item" as const : section.kind === "risks" ? "risk" as const : section.kind === "open_questions" ? "open_question" as const : "summary" as const,
            text: section.content,
            citationIds: [],
          })),
        ],
      }
      await Bun.write(paths.timelinePath, JSON.stringify(timeline, null, 2))
      await Bun.write(paths.notesPath, notes.text)
      await Bun.write(join(analysisPath, "notes.structured.json"), JSON.stringify(structuredNotes, null, 2))
      await logStage("generating_notes", "completed")
    } else {
      await logStage("generating_notes", "completed", { skipped: true })
    }

    if (input.memoryStore) {
      currentStage = "indexing_memory"
      await logStage("indexing_memory", "started")

      await input.memoryStore.upsertMeeting({
        id: meetingData.id,
        title: meetingData.title,
        status: "processed",
        durationMs: durationMs || undefined,
      })

      const docs = extractMemoryDocuments({
        meetingId: meetingData.id,
        transcript,
        socialSignals: signals,
        notes: await Bun.file(paths.notesPath).text().catch(() => undefined),
      })
      await input.memoryStore.upsertDocuments(docs)
      await logStage("indexing_memory", "completed", { documentCount: docs.length })
    }

    await logStage("processing", "completed", { socialPartial })
    await updateMeetingIndex(input.meetingPath, { status: "processed", clearLastError: true })

    if (input.extensionHost) {
      const meeting = await Bun.file(join(input.meetingPath, "meeting.json")).json() as import("../storage/file-meeting-store").MeetingIndex
      await input.extensionHost.emit({
        name: "meeting.processed",
        meeting,
        meetingPath: input.meetingPath,
        notesPath: paths.notesPath,
        timelinePath: paths.timelinePath,
      })
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    await logStage(currentStage, "failed", { error: errorMessage })
    await updateMeetingIndex(input.meetingPath, {
      status: "failed",
      lastError: { message: errorMessage, stage: currentStage },
    })
    if (input.extensionHost) {
      const meetingId = (await Bun.file(join(input.meetingPath, "meeting.json")).json() as { id: string }).id
      await input.extensionHost.emit({
        name: "meeting.failed",
        meetingId,
        meetingPath: input.meetingPath,
        stage: currentStage,
        message: errorMessage,
      })
    }
    throw error
  }
}

function resolveMeetingMedia(meeting: { media?: MeetingMedia }): MeetingMedia {
  return meeting.media ?? { kind: "video", originalPath: "media/original.mp4" }
}
