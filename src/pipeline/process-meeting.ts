import { appendFile, mkdir, rm } from "node:fs/promises"
import { dirname, join } from "node:path"

import { notifyProcessingComplete } from "../notify/process-notification"

import type { ProcessFromStage } from "../cli/parse-process-args"
import type { GranaryPresentationConfig } from "../config/granary-config"
import { resolvePresentationConfig } from "../config/presentation-config"
import type { PresentationAnalysis } from "../domain/presentation"
import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFramesManifest } from "../domain/visual-frame"
import type { ExtensionHost } from "../extension-api/extension-host"
import type { VisionLlmProvider } from "../extension-api/extension-registry"
import type { LlmCompletionInput, LlmCompletionResult, SocialAnalysisProvider, TranscribeOptions } from "../extension-api/extension-registry"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { extractMemoryDocuments } from "../memory/index-meeting-memory"
import type { MeetingMemoryStore, MemorySearchResult } from "../memory/memory-store"
import type { MeetingMedia } from "../storage/meeting-media"
import { mergeSpeakersFromTranscript, updateMeetingIndex } from "../storage/update-meeting-index"
import { buildExtractAudioCommand, buildSpeakerClipCommand } from "../utils/ffmpeg"
import { createFfprobeRunner } from "../utils/ffprobe-runner"
import { loadVisualFramesManifest } from "./analysis-artifacts"
import { analyzeSocialClips } from "./analyze-social-clips"
import { DEFAULT_CLIP_PLANNING_CONFIG } from "./clip-planning-config"
import type { ClipPlanningConfig } from "./clip-planning-config"
import { detectVideoTiles } from "./detect-video-tiles"
import { enrichNotesWithFrames } from "./enrich-notes-with-frames"
import { extractVisualFrames } from "./extract-visual-frames"
import { buildProductionNotesPrompt } from "./generate-notes"
import { applyAudioDurationToUntimedTranscript } from "./normalize-untimed-transcript"
import { formatProcessDryRunReport, planProcessStages } from "./plan-process-stages"
import { processPresentationStages } from "./process-presentation-stages"
import {
  artifactPaths,
  fileExists,
  shouldRunExtractAudio,
  shouldRunFrameCuration,
  shouldRunNotes,
  shouldRunPreviewFrames,
  shouldRunSocial,
  shouldRunTimeline,
  shouldRunTranscribe,
  shouldRunVisualFrames,
  socialSkipReason,
} from "./process-stage-artifacts"
import { planSpeakerVideoClips } from "./segment-speaker-video"
import { type ActiveSpeakerCropConfig, type CropPlan, assignSpeakerTiles, buildCropPlans } from "./speaker-tile-crop"
import { NOTES_JSON_SCHEMA, notesMarkdownFromCompletion, parseStructuredNotes } from "./structured-notes"
import { synthesizeTimeline } from "./synthesize-timeline"
import { trackVideoTiles } from "./track-video-tiles"
import { mergeVisualFramesIntoTimeline } from "./visual-frame-timeline"

type ProcessingStageStatus = "started" | "completed" | "failed"

export async function processMeeting(input: {
  meetingPath: string
  granaryHome?: string
  runCommand(command: string[]): Promise<void>
  transcriptionProvider: { transcribe(audioPath: string, options?: TranscribeOptions): Promise<SpeakerTranscript> }
  socialAnalysisProvider: SocialAnalysisProvider
  llmProvider: { complete(input: LlmCompletionInput): Promise<LlmCompletionResult> }
  memoryStore?: MeetingMemoryStore
  extensionHost?: ExtensionHost
  from?: ProcessFromStage
  dryRun?: boolean
  writeDryRunReport?: (text: string) => void
  clipPlanning?: ClipPlanningConfig
  maxParallelSocialUploads?: number
  activeSpeakerCrop?: ActiveSpeakerCropConfig
  notesSystemPrompt?: string
  socialEnabled?: boolean
  presentationConfig?: GranaryPresentationConfig
  visionProvider?: VisionLlmProvider
}): Promise<void> {
  if (input.dryRun) {
    await runProcessDryRun(input)
    return
  }

  const from = input.from ?? "scratch"
  const clipPlanning = input.clipPlanning ?? DEFAULT_CLIP_PLANNING_CONFIG
  const socialEnabled = input.socialEnabled ?? true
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
      attendees?: string[]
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
      contextBias: [meetingData.title, ...(meetingData.attendees ?? [])],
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

    const { signals, socialPartial } = await processSocialStage({
      input,
      meetingPath: input.meetingPath,
      from,
      clipPlanning,
      analysisPath,
      transcript,
      originalMediaPath,
      isVideo,
      socialEnabled,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    await Bun.write(paths.socialPath, JSON.stringify({ signals }, null, 2))

    const timeline = await processTimelineStage({
      input,
      from,
      meetingData,
      transcript,
      signals,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    const { timeline: timelineWithFrames, manifest: visualFramesManifest } = await processVisualFramesStage({
      input: {
        meetingPath: input.meetingPath,
        runCommand: input.runCommand,
        presentationConfig: input.presentationConfig,
        visionProvider: input.visionProvider,
      },
      from,
      isVideo,
      originalMediaPath,
      meetingData,
      transcript,
      timeline,
      durationMs,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    const presentationAnalysis = await processPresentationStages({
      meetingPath: input.meetingPath,
      meetingId: meetingData.id,
      meetingTitle: meetingData.title,
      from,
      transcript,
      durationMs,
      visualFramesManifest,
      presentationConfig: input.presentationConfig,
      visionProvider: input.visionProvider,
      memoryStore: input.memoryStore,
      runCommand: input.runCommand,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    await processNotesStage({
      input,
      meetingPath: input.meetingPath,
      from,
      hasNotes,
      analysisPath,
      meetingData,
      transcript,
      timeline: timelineWithFrames,
      visualFramesManifest,
      presentationAnalysis,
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
      signals,
      durationMs,
      paths,
      setStage: (s) => {
        currentStage = s
      },
      logStage,
    })

    await logStage("processing", "completed", { socialPartial })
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
  contextBias,
  transcriptPath,
  setStage,
  logStage,
}: {
  input: {
    transcriptionProvider: { transcribe(audioPath: string, options?: TranscribeOptions): Promise<SpeakerTranscript> }
  }
  from: ProcessFromStage
  hasTranscript: boolean
  audioPath: string
  contextBias: string[]
  transcriptPath: string
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<SpeakerTranscript> {
  if (shouldRunTranscribe(from, hasTranscript)) {
    setStage("transcribing")
    await logStage("transcribing", "started")
    let transcript = await input.transcriptionProvider.transcribe(audioPath, { contextBias })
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

async function processSocialStage({
  input,
  meetingPath,
  from,
  clipPlanning,
  analysisPath,
  transcript,
  originalMediaPath,
  isVideo,
  socialEnabled,
  paths,
  setStage,
  logStage,
}: {
  input: {
    runCommand(command: string[]): Promise<void>
    socialAnalysisProvider: SocialAnalysisProvider
    maxParallelSocialUploads?: number
    activeSpeakerCrop?: ActiveSpeakerCropConfig
  }
  meetingPath: string
  from: ProcessFromStage
  clipPlanning: ClipPlanningConfig
  analysisPath: string
  transcript: SpeakerTranscript
  originalMediaPath: string
  isVideo: boolean
  socialEnabled: boolean
  paths: ReturnType<typeof artifactPaths>
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<{ signals: NormalizedSocialSignal[]; socialPartial: boolean }> {
  let signals: NormalizedSocialSignal[] = []
  let socialPartial = false

  if (shouldRunSocial(from, isVideo, socialEnabled)) {
    setStage("segmenting_video")
    await logStage("segmenting_video", "started")

    const clipsPath = join(analysisPath, "clips")
    const rawSocialPath = join(analysisPath, "interhuman.raw.jsonl")
    await mkdir(clipsPath, { recursive: true })
    await rm(rawSocialPath, { force: true })

    const clips = planSpeakerVideoClips(transcript.segments, clipPlanning)
    await logStage("segmenting_video", "completed", { clipCount: clips.length })
    const cropPlans = await processActiveSpeakerCropStage({
      input,
      originalMediaPath,
      transcript,
      clips,
      paths,
      logStage,
    })

    const socialResult = await analyzeSocialClips({
      clips,
      clipsPath,
      originalMediaPath,
      rawSocialPath,
      socialProvider: input.socialAnalysisProvider,
      runCommand: input.runCommand,
      buildSpeakerClipCommand: buildSpeakerClipCommand,
      cropPlans,
      maxParallelUploads: input.maxParallelSocialUploads,
      cacheDir: join(analysisPath, "social-cache"),
      logStage,
    })

    signals = socialResult.signals
    socialPartial = socialResult.partial

    if (socialPartial) {
      await updateMeetingIndex(meetingPath, { socialAnalysisPartial: true })
    }

    return { signals, socialPartial }
  }

  if (await fileExists(paths.socialPath)) {
    const socialFile = await Bun.file(paths.socialPath).json() as { signals: NormalizedSocialSignal[] }
    signals = socialFile.signals
  }

  const skipReason = socialSkipReason(isVideo, socialEnabled)
  const skipDetails = skipReason ? { skipped: true, reason: skipReason } : { skipped: true }
  await logStage("segmenting_video", "completed", { clipCount: 0, ...skipDetails })
  await logStage("analyzing_social", "completed", skipDetails)

  return { signals, socialPartial }
}

async function processActiveSpeakerCropStage({
  input,
  originalMediaPath,
  transcript,
  clips,
  paths,
  logStage,
}: {
  input: { activeSpeakerCrop?: ActiveSpeakerCropConfig; runCommand(command: string[]): Promise<void> }
  originalMediaPath: string
  transcript: SpeakerTranscript
  clips: ReturnType<typeof planSpeakerVideoClips>
  paths: ReturnType<typeof artifactPaths>
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<CropPlan[] | undefined> {
  const config = input.activeSpeakerCrop
  if (!config?.enabled || clips.length === 0) return undefined

  await logStage("detecting_tiles", "started")
  const detected = await detectVideoTiles({
    videoPath: originalMediaPath,
    transcript,
    ffprobe: createFfprobeRunner(),
    runCommand: input.runCommand,
    framesPath: join(paths.tileTracksPath, "..", "tile-frame-samples"),
    cropPaddingPx: config.cropPaddingPx,
    tileSampleFps: config.tileSampleFps,
    clips,
  })
  await logStage("detecting_tiles", "completed", {
    tileCount: detected.tiles.length,
    method: detected.method,
    confidence: detected.confidence,
    fallbackReason: detected.fallbackReason,
    sampledFrameCount: detected.sampledFrameCount,
  })

  await logStage("tracking_tiles", "started")
  const tileTracks = trackVideoTiles(detected.tiles)
  await Bun.write(paths.tileTracksPath, JSON.stringify({ ...detected, tiles: tileTracks, frames: detected.frames.map((frame) => ({ path: frame.path, timestampMs: frame.timestampMs, width: frame.width, height: frame.height })) }, null, 2))
  await logStage("tracking_tiles", "completed", { tileCount: tileTracks.length })

  await logStage("assigning_speaker_tiles", "started")
  const assignments = assignSpeakerTiles({
    clips,
    transcript,
    tileTracks,
    confidenceThreshold: config.confidenceThreshold,
    frames: detected.frames,
  })
  const cropPlans = buildCropPlans({ assignments, tileTracks })
  await Bun.write(paths.speakerTileAssignmentsPath, JSON.stringify({ assignments }, null, 2))
  await Bun.write(paths.cropPlansPath, JSON.stringify({ cropPlans }, null, 2))
  await logStage("assigning_speaker_tiles", "completed", {
    assignmentCount: assignments.length,
    croppedClipCount: cropPlans.filter((plan) => plan.mode === "crop").length,
    fallbackClipCount: cropPlans.filter((plan) => plan.mode === "full_frame").length,
  })
  return cropPlans
}

async function processTimelineStage({
  from,
  meetingData,
  transcript,
  signals,
  paths,
  setStage,
  logStage,
}: {
  from: ProcessFromStage
  meetingData: { id: string }
  transcript: SpeakerTranscript
  signals: NormalizedSocialSignal[]
  paths: ReturnType<typeof artifactPaths>
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}) {
  let timeline = (await Bun.file(paths.timelinePath).json().catch(() => null)) as Awaited<ReturnType<typeof synthesizeTimeline>> | null

  if (shouldRunTimeline(from) || !timeline) {
    setStage("synthesizing_timeline")
    await logStage("synthesizing_timeline", "started")
    timeline = synthesizeTimeline({ meetingId: meetingData.id, transcript, socialSignals: signals })
    await Bun.write(paths.timelinePath, JSON.stringify(timeline, null, 2))
    await logStage("synthesizing_timeline", "completed", { eventCount: timeline.events.length })
    return timeline
  }

  await logStage("synthesizing_timeline", "completed", { skipped: true, eventCount: timeline.events.length })
  return timeline
}

async function processVisualFramesStage({
  input,
  from,
  isVideo,
  originalMediaPath,
  meetingData,
  transcript,
  timeline,
  durationMs,
  paths,
  setStage,
  logStage,
}: {
  input: {
    meetingPath: string
    runCommand(command: string[]): Promise<void>
    presentationConfig?: GranaryPresentationConfig
    visionProvider?: VisionLlmProvider
  }
  from: ProcessFromStage
  isVideo: boolean
  originalMediaPath: string
  meetingData: { id: string; title: string }
  transcript: SpeakerTranscript
  timeline: Awaited<ReturnType<typeof synthesizeTimeline>>
  durationMs: number | undefined
  paths: ReturnType<typeof artifactPaths>
  setStage: (stage: string) => void
  logStage: (stage: string, status: ProcessingStageStatus, details?: Record<string, unknown>) => Promise<void>
}): Promise<{ timeline: Awaited<ReturnType<typeof synthesizeTimeline>>; manifest?: VisualFramesManifest }> {
  const hasFramesManifest = await fileExists(paths.framesManifestPath)
  const presentationConfig = resolvePresentationConfig(input.presentationConfig)
  const presentationMode = presentationConfig.mode
  if (!shouldRunVisualFrames(from, hasFramesManifest, isVideo, presentationMode)) {
    const existing = await loadVisualFramesManifest(input.meetingPath)
    await logStage("extracting_visual_frames", "completed", { skipped: true, frameCount: existing?.frames.length ?? 0 })
    return { timeline: mergeVisualFramesIntoTimeline(timeline, existing), manifest: existing }
  }

  const hasPreviewManifest = await fileExists(paths.previewFramesManifestPath)
  const hasCuration = await fileExists(paths.frameCurationPath)
  const curatorEnabled = presentationConfig.curator.enabled

  if (curatorEnabled) {
    const runPreview = shouldRunPreviewFrames(from, hasPreviewManifest, curatorEnabled, isVideo, presentationMode)
    const runCuration = shouldRunFrameCuration(
      from,
      hasCuration,
      curatorEnabled,
      isVideo,
      Boolean(input.visionProvider),
      presentationMode,
    )

    if (runPreview) {
      setStage("extracting_preview_frames")
      await logStage("extracting_preview_frames", "started")
    }
    if (runCuration) {
      setStage("curating_visual_frames")
      await logStage("curating_visual_frames", "started")
    }
  }

  setStage("extracting_visual_frames")
  await logStage("extracting_visual_frames", "started")

  const { manifest, timelineEvents, curation } = await extractVisualFrames({
    meetingId: meetingData.id,
    meetingPath: input.meetingPath,
    meetingTitle: meetingData.title,
    videoPath: originalMediaPath,
    transcript,
    timeline,
    durationMs,
    runCommand: input.runCommand,
    presentationConfig,
    visionProvider: input.visionProvider,
    skipPreview: !shouldRunPreviewFrames(from, hasPreviewManifest, curatorEnabled, isVideo, presentationMode),
    skipCuration: !shouldRunFrameCuration(
      from,
      hasCuration,
      curatorEnabled,
      isVideo,
      Boolean(input.visionProvider),
      presentationMode,
    ),
  })

  if (curatorEnabled) {
    if (shouldRunPreviewFrames(from, hasPreviewManifest, curatorEnabled, isVideo, presentationMode)) {
      await logStage("extracting_preview_frames", "completed", {
        previewFrameCount: (await Bun.file(paths.previewFramesManifestPath).json() as { frames: unknown[] }).frames.length,
      })
    } else if (hasPreviewManifest) {
      await logStage("extracting_preview_frames", "completed", { skipped: true })
    }

    if (curation) {
      await logStage("curating_visual_frames", "completed", { selectedCount: curation.selected.length })
    } else if (curatorEnabled && !input.visionProvider) {
      await logStage("curating_visual_frames", "completed", { skipped: true, reason: "no_vision_provider" })
    } else if (hasCuration) {
      await logStage("curating_visual_frames", "completed", { skipped: true })
    }
  }

  await Bun.write(paths.framesManifestPath, JSON.stringify(manifest, null, 2))

  const timelineWithFrames = mergeVisualFramesIntoTimeline(timeline, manifest, timelineEvents)
  await Bun.write(paths.timelinePath, JSON.stringify(timelineWithFrames, null, 2))
  await logStage("extracting_visual_frames", "completed", {
    frameCount: manifest.frames.length,
    curated: Boolean(curation),
  })
  return { timeline: timelineWithFrames, manifest }
}

async function processNotesStage({
  input,
  meetingPath,
  from,
  hasNotes,
  analysisPath,
  meetingData,
  transcript,
  timeline,
  visualFramesManifest,
  presentationAnalysis,
  paths,
  setStage,
  logStage,
}: {
  input: {
    memoryStore?: MeetingMemoryStore
    llmProvider: { complete(input: LlmCompletionInput): Promise<LlmCompletionResult> }
    notesSystemPrompt?: string
  }
  meetingPath: string
  from: ProcessFromStage
  hasNotes: boolean
  analysisPath: string
  meetingData: { id: string; title: string }
  transcript: SpeakerTranscript
  timeline: Awaited<ReturnType<typeof synthesizeTimeline>>
  visualFramesManifest?: VisualFramesManifest
  presentationAnalysis?: PresentationAnalysis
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

  const manifest = visualFramesManifest ?? (await loadVisualFramesManifest(meetingPath))

  const prompt = buildProductionNotesPrompt({
    meetingId: meetingData.id,
    title: meetingData.title,
    timeline,
    memory: memoryContext,
    speakers: transcript.speakers,
    visualFrames: manifest,
    presentationAnalysis,
  })

  const request = { prompt, system: input.notesSystemPrompt, temperature: 0.2 }
  // Models without structured-output support reject the schema, so retry as plain Markdown.
  const notes = await input.llmProvider
    .complete({ ...request, jsonSchema: NOTES_JSON_SCHEMA })
    .catch(() => input.llmProvider.complete(request))
  const enrichedMarkdown = enrichNotesWithFrames(notesMarkdownFromCompletion(notes.text), manifest)
  const structuredNotes = parseStructuredNotes(enrichedMarkdown)
  const speechEvents = timeline.events.filter((event) => event.type !== "note")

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
  await Bun.write(paths.notesPath, enrichedMarkdown)
  await Bun.write(join(analysisPath, "notes.structured.json"), JSON.stringify({ ...structuredNotes, markdown: enrichedMarkdown }, null, 2))
  await logStage("generating_notes", "completed", { frameCount: manifest?.frames.length ?? 0 })
}


async function processMemoryIndexStage({
  input,
  meetingData,
  transcript,
  signals,
  durationMs,
  paths,
  setStage,
  logStage,
}: {
  input: { memoryStore?: MeetingMemoryStore }
  meetingData: { id: string; title: string }
  transcript: SpeakerTranscript
  signals: NormalizedSocialSignal[]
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
    socialSignals: signals,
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

type NotesSectionKind = "decision" | "action_item" | "risk" | "open_question" | "summary" | "presentation"

function mapSectionKind(kind: string): NotesSectionKind {
  if (kind === "decisions") return "decision"
  if (kind === "action_items") return "action_item"
  if (kind === "risks") return "risk"
  if (kind === "open_questions") return "open_question"
  if (kind === "presentation") return "presentation"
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
  clipPlanning?: ClipPlanningConfig
  memoryStore?: MeetingMemoryStore
  socialEnabled?: boolean
  presentationConfig?: GranaryPresentationConfig
  visionProvider?: VisionLlmProvider
}): Promise<void> {
  const write = input.writeDryRunReport ?? ((text: string) => process.stdout.write(`${text}\n`))
  const from = input.from ?? "scratch"
  const clipPlanning = input.clipPlanning ?? DEFAULT_CLIP_PLANNING_CONFIG
  const paths = artifactPaths(input.meetingPath)

  const meetingData = await Bun.file(join(input.meetingPath, "meeting.json")).json() as {
    id: string
    durationMs?: number
    media?: MeetingMedia
  }

  const media = resolveMeetingMedia(meetingData)
  const hasAudio = media.kind === "audio" || (await fileExists(paths.audioPath))
  const hasTranscript = await fileExists(paths.transcriptPath)
  const hasNotes = await fileExists(paths.notesPath)
  const hasTimeline = await fileExists(paths.timelinePath)
  const hasFramesManifest = await fileExists(paths.framesManifestPath)
  const hasPreviewFramesManifest = await fileExists(paths.previewFramesManifestPath)
  const hasFrameCuration = await fileExists(paths.frameCurationPath)
  const hasPresentationSegments = await fileExists(paths.presentationSegmentsPath)
  const hasPresentationDeck = await fileExists(paths.presentationDeckPath)
  const hasPresentationAnalysis = await fileExists(paths.presentationAnalysisPath)
  const presentationMode = resolvePresentationConfig(input.presentationConfig).mode
  const isVideo = media.kind === "video"

  let transcript: SpeakerTranscript | undefined
  if (hasTranscript) {
    transcript = await Bun.file(paths.transcriptPath).json() as SpeakerTranscript
  }

  const transcriptDurationMs = transcript?.segments.reduce((max, segment) => Math.max(max, segment.endMs), 0)
  const durationMs = transcriptDurationMs || meetingData.durationMs

  const plan = planProcessStages(
    input.meetingPath,
    from,
    {
      isVideo,
      hasAudio,
      hasTranscript,
      hasNotes,
      hasTimeline,
      hasFramesManifest,
      hasPreviewFramesManifest,
      hasFrameCuration,
      hasPresentationSegments,
      hasPresentationDeck,
      hasPresentationAnalysis,
      presentationMode,
      presentationConfig: input.presentationConfig,
      transcript,
      durationMs: durationMs || undefined,
      hasMemoryStore: Boolean(input.memoryStore),
      socialEnabled: input.socialEnabled,
      hasVisionProvider: Boolean(input.visionProvider),
    },
    { clipPlanning },
  )

  write(formatProcessDryRunReport(meetingData.id, plan))
}

