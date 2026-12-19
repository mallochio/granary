import { appendFile, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"

import { notifyProcessingComplete } from "../notify/process-notification"

import type { ProcessFromStage } from "../cli/parse-process-args"
import type { SpeakerTranscript } from "../domain/transcript"
import type { ExtensionHost } from "../extension-api/extension-host"
import type { LlmCompletionInput, LlmCompletionResult } from "../extension-api/extension-registry"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { extractMemoryDocuments } from "../memory/index-meeting-memory"
import type { MeetingMemoryStore, MemorySearchResult } from "../memory/memory-store"
import type { MeetingMedia } from "../storage/meeting-media"
import { mergeSpeakersFromTranscript, updateMeetingIndex } from "../storage/update-meeting-index"
import { buildExtractAudioCommand } from "../utils/ffmpeg"
import { createFfprobeRunner } from "../utils/ffprobe-runner"
import { buildProductionNotesPrompt } from "./generate-notes"
import { applyAudioDurationToUntimedTranscript } from "./normalize-untimed-transcript"
import { formatProcessDryRunReport, planProcessStages } from "./plan-process-stages"
import {
  artifactPaths,
  fileExists,
  shouldRunExtractAudio,
  shouldRunNotes,
  shouldRunTimeline,
  shouldRunTranscribe,
} from "./process-stage-artifacts"
import { parseStructuredNotes } from "./structured-notes"
import { synthesizeTimeline } from "./synthesize-timeline"

type ProcessingStageStatus = "started" | "completed" | "failed"

export async function processMeeting(input: {
  meetingPath: string
  granaryHome?: string
  runCommand(command: string[]): Promise<void>
  transcriptionProvider: { transcribe(audioPath: string): Promise<SpeakerTranscript> }
  llmProvider: { complete(input: LlmCompletionInput): Promise<LlmCompletionResult> }
  memoryStore?: MeetingMemoryStore
  extensionHost?: ExtensionHost
  from?: ProcessFromStage
  dryRun?: boolean
  writeDryRunReport?: (text: string) => void
  notesSystemPrompt?: string
}): Promise<void> {
  if (input.dryRun) {
    await runProcessDryRun(input)
    return
  }

  const from = input.from ?? "scratch"
  const analysisPath = join(input.meetingPath, "analysis")
  const paths = artifactPaths(input.meetingPath)
  await mkdir(analysisPath, { recursive: true })
  const logPath = join(analysisPath, "processing-log.jsonl")

  let currentStage = "importing"

  async function logStage(stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) {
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
    const audioPath = resolveAudioPath(media.kind, originalMediaPath, paths.audioPath)

    const hasAudio = media.kind === "audio" || (await fileExists(paths.audioPath))
    const hasTranscript = await fileExists(paths.transcriptPath)
    const hasNotes = await fileExists(paths.notesPath)
    const isVideo = media.kind === "video"

    await processExtractAudioStage({
      input,
      from,
      hasAudio,
      isVideo,
      originalMediaPath,
      audioPath,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    const transcript = await processTranscribeStage({
      input,
      from,
      hasTranscript,
      audioPath,
      transcriptPath: paths.transcriptPath,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    const { durationMs } = await updateSpeakersAndDuration({
      input,
      meetingData,
      transcript,
    })

    const timeline = await processTimelineStage({
      input,
      from,
      meetingData,
      transcript,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    await processNotesStage({
      input,
      from,
      hasNotes,
      analysisPath,
      meetingData,
      transcript,
      timeline,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    await processMemoryIndexStage({
      input,
      meetingData,
      transcript,
      durationMs,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    await logStage("processing", "completed")
    await updateMeetingIndex(input.meetingPath, { status: "processed", clearLastError: true })

    notifyProcessingComplete({
      title: meetingData.title,
      meetingId: meetingData.id,
      granaryHome: resolveGranaryHome(input),
      success: true,
    })
    await emitMeetingProcessed({ input, paths })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    await logStage(currentStage, "failed", { error: errorMessage })
    await updateMeetingIndex(input.meetingPath, {
      status: "failed",
      lastError: { message: errorMessage, stage: currentStage },
    })

    let meetingId = "unknown"
    let title = "Meeting"
    try {
      const meeting = await Bun.file(join(input.meetingPath, "meeting.json")).json() as { id: string; title: string }
      meetingId = meeting.id
      title = meeting.title
    } catch {
      // keep fallback values when meeting metadata is unavailable
    }

    notifyProcessingComplete({
      title,
      meetingId,
      granaryHome: resolveGranaryHome(input),
      success: false,
      errorMessage,
    })
    await emitMeetingFailed({ input, currentStage, errorMessage })
    throw error
  }
}

async function processExtractAudioStage({
  input,
  from,
  hasAudio,
  isVideo,
  originalMediaPath,
  audioPath,
  setStage,
  logStage,
}: {
  input: {
    meetingPath: string
    runCommand(command: string[]): Promise<void>
  }
  from: ProcessFromStage
  hasAudio: boolean
  isVideo: boolean
  originalMediaPath: string
  audioPath: string
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<void> {
  if (shouldRunExtractAudio(from, hasAudio, isVideo)) {
    setStage("extracting_audio")
    await logStage("extracting_audio", "started")
    await input.runCommand(buildExtractAudioCommand(originalMediaPath, audioPath))
    await logStage("extracting_audio", "completed")
    return
  }

  await logStage("extracting_audio", "completed", { skipped: true, reason: hasAudio ? "artifact_exists" : "audio_source" })
}

async function processTranscribeStage({
  input,
  from,
  hasTranscript,
  audioPath,
  transcriptPath,
  setStage,
  logStage,
}: {
  input: {
    transcriptionProvider: { transcribe(audioPath: string): Promise<SpeakerTranscript> }
  }
  from: ProcessFromStage
  hasTranscript: boolean
  audioPath: string
  transcriptPath: string
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<SpeakerTranscript> {
  if (shouldRunTranscribe(from, hasTranscript)) {
    setStage("transcribing")
    await logStage("transcribing", "started")
    let transcript = await input.transcriptionProvider.transcribe(audioPath)
    const maxEndMs = transcript.segments.reduce((max, segment) => Math.max(max, segment.endMs), 0)
    if (maxEndMs === 0 && transcript.segments.length > 0) {
      const probe = await createFfprobeRunner()(audioPath).catch(() => ({ durationMs: undefined }))
      transcript = applyAudioDurationToUntimedTranscript(transcript, probe.durationMs ?? 0)
    }
    await Bun.write(transcriptPath, JSON.stringify(transcript, null, 2))
    await logStage("transcribing", "completed", { segmentCount: transcript.segments.length })
    return transcript
  }

  const transcript = await Bun.file(transcriptPath).json() as SpeakerTranscript
  await logStage("transcribing", "completed", { skipped: true, segmentCount: transcript.segments.length })
  return transcript
}

async function updateSpeakersAndDuration({
  input,
  meetingData,
  transcript,
}: {
  input: { meetingPath: string }
  meetingData: { speakers?: Array<{ id: string; label: string; source?: string }> }
  transcript: SpeakerTranscript
}): Promise<{ durationMs: number | undefined }> {
  const durationMs = transcript.segments.reduce((max, segment) => Math.max(max, segment.endMs), 0)
  await updateMeetingIndex(input.meetingPath, {
    speakers: mergeSpeakersFromTranscript(meetingData.speakers ?? [], transcript.speakers),
    durationMs: durationMs || undefined,
  })
  return { durationMs: durationMs || undefined }
}

async function processTimelineStage({
  from,
  meetingData,
  transcript,
  paths,
  setStage,
  logStage,
}: {
  from: ProcessFromStage
  meetingData: { id: string }
  transcript: SpeakerTranscript
  paths: ReturnType<typeof artifactPaths>
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}) {
  let timeline = (await Bun.file(paths.timelinePath).json().catch(() => null)) as Awaited<ReturnType<typeof synthesizeTimeline>> | null

  if (shouldRunTimeline(from) || !timeline) {
    setStage("synthesizing_timeline")
    await logStage("synthesizing_timeline", "started")
    timeline = synthesizeTimeline({ meetingId: meetingData.id, transcript })
    await Bun.write(paths.timelinePath, JSON.stringify(timeline, null, 2))
    await logStage("synthesizing_timeline", "completed", { eventCount: timeline.events.length })
    return timeline
  }

  await logStage("synthesizing_timeline", "completed", { skipped: true, eventCount: timeline.events.length })
  return timeline
}

async function processNotesStage({
  input,
  from,
  hasNotes,
  analysisPath,
  meetingData,
  transcript,
  timeline,
  paths,
  setStage,
  logStage,
}: {
  input: {
    memoryStore?: MeetingMemoryStore
    llmProvider: { complete(input: LlmCompletionInput): Promise<LlmCompletionResult> }
    notesSystemPrompt?: string
  }
  from: ProcessFromStage
  hasNotes: boolean
  analysisPath: string
  meetingData: { id: string; title: string }
  transcript: SpeakerTranscript
  timeline: Awaited<ReturnType<typeof synthesizeTimeline>>
  paths: ReturnType<typeof artifactPaths>
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<void> {
  if (!shouldRunNotes(from, hasNotes)) {
    await logStage("generating_notes", "completed", { skipped: true })
    return
  }

  setStage("generating_notes")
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
    speakers: transcript.speakers,
  })

  const notes = await input.llmProvider.complete({
    prompt,
    system: input.notesSystemPrompt,
    temperature: 0.2,
  })
  const structuredNotes = parseStructuredNotes(notes.text)
  // Timelines written by older versions can hold event types this version no longer produces; keep only speech.
  const speechEvents = timeline.events.filter((event) => event.type === "transcript")

  const nextTimeline = {
    ...timeline,
    events: [
      ...speechEvents,
      ...structuredNotes.sections.map((section, index) => ({
        id: `note_${index}_${section.kind}`,
        type: "note" as const,
        startMs: 0,
        section: mapSectionKind(section.kind),
        text: section.content,
        citationIds: [],
      })),
    ],
  }

  await Bun.write(paths.timelinePath, JSON.stringify(nextTimeline, null, 2))
  await Bun.write(paths.notesPath, notes.text)
  await Bun.write(join(analysisPath, "notes.structured.json"), JSON.stringify({ ...structuredNotes, markdown: notes.text }, null, 2))
  await logStage("generating_notes", "completed")
}


async function processMemoryIndexStage({
  input,
  meetingData,
  transcript,
  durationMs,
  paths,
  setStage,
  logStage,
}: {
  input: { memoryStore?: MeetingMemoryStore }
  meetingData: { id: string; title: string }
  transcript: SpeakerTranscript
  durationMs: number | undefined
  paths: ReturnType<typeof artifactPaths>
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<void> {
  if (!input.memoryStore) return

  setStage("indexing_memory")
  await logStage("indexing_memory", "started")

  await input.memoryStore.upsertMeeting({
    id: meetingData.id,
    title: meetingData.title,
    status: "processed",
    durationMs: durationMs || undefined,
  })

  const docs = extractMemoryDocuments({
    meetingId: meetingData.id,
    meetingTitle: meetingData.title,
    transcript,
    notes: await Bun.file(paths.notesPath).text().catch(() => undefined),
  })

  await input.memoryStore.upsertDocuments(docs)
  await logStage("indexing_memory", "completed", { documentCount: docs.length })
}

async function emitMeetingProcessed({ input, paths }: { input: { extensionHost?: ExtensionHost; meetingPath: string }; paths: ReturnType<typeof artifactPaths> }): Promise<void> {
  if (!input.extensionHost) return

  const meeting = await Bun.file(join(input.meetingPath, "meeting.json")).json() as import("../storage/file-meeting-store").MeetingIndex
  await input.extensionHost.emit({
    name: "meeting.processed",
    meeting,
    meetingPath: input.meetingPath,
    notesPath: paths.notesPath,
    timelinePath: paths.timelinePath,
  })
}

async function emitMeetingFailed({
  input,
  currentStage,
  errorMessage,
}: {
  input: { extensionHost?: ExtensionHost; meetingPath: string }
  currentStage: string
  errorMessage: string
}): Promise<void> {
  if (!input.extensionHost) return

  const meetingId = (await Bun.file(join(input.meetingPath, "meeting.json")).json() as { id: string }).id
  await input.extensionHost.emit({
    name: "meeting.failed",
    meetingId,
    meetingPath: input.meetingPath,
    stage: currentStage,
    message: errorMessage,
  })
}

function resolveMeetingMedia(meeting: { media?: MeetingMedia }): MeetingMedia {
  return meeting.media ?? { kind: "video", originalPath: "media/original.mp4" }
}

type NotesSectionKind = "decision" | "action_item" | "risk" | "open_question" | "summary"

function mapSectionKind(kind: string): NotesSectionKind {
  if (kind === "decisions") return "decision"
  if (kind === "action_items") return "action_item"
  if (kind === "risks") return "risk"
  if (kind === "open_questions") return "open_question"
  return "summary"
}

function resolveAudioPath(kind: MeetingMedia["kind"], originalMediaPath: string, extractedAudioPath: string): string {
  return kind === "audio" ? originalMediaPath : extractedAudioPath
}

function resolveGranaryHome(input: { granaryHome?: string; meetingPath: string }): string {
  return input.granaryHome ?? dirname(dirname(input.meetingPath))
}

async function runProcessDryRun(input: {
  meetingPath: string
  from?: ProcessFromStage
  writeDryRunReport?: (text: string) => void
  memoryStore?: MeetingMemoryStore
}): Promise<void> {
  const write = input.writeDryRunReport ?? ((text: string) => process.stdout.write(`${text}\n`))
  const from = input.from ?? "scratch"
  const paths = artifactPaths(input.meetingPath)

  const meetingData = await Bun.file(join(input.meetingPath, "meeting.json")).json() as {
    id: string
    media?: MeetingMedia
  }

  const media = resolveMeetingMedia(meetingData)
  const hasAudio = media.kind === "audio" || (await fileExists(paths.audioPath))
  const hasTranscript = await fileExists(paths.transcriptPath)
  const hasNotes = await fileExists(paths.notesPath)
  const hasTimeline = await fileExists(paths.timelinePath)
  const isVideo = media.kind === "video"

  const plan = planProcessStages(
    input.meetingPath,
    from,
    {
      isVideo,
      hasAudio,
      hasTranscript,
      hasNotes,
      hasTimeline,
      hasMemoryStore: Boolean(input.memoryStore),
    },
  )

  write(formatProcessDryRunReport(meetingData.id, plan))
}

