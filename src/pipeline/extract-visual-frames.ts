import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import type { ResolvedPresentationConfig } from "../config/presentation-config"
import { resolvePresentationConfig } from "../config/presentation-config"
import type { FrameCuration } from "../domain/frame-curation"
import type { MeetingTimeline } from "../domain/timeline"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFrameRecord, VisualFramesManifest } from "../domain/visual-frame"
import type { VisionLlmProvider } from "../extension-api/extension-registry"
import { buildExtractJpegFrameAtCommand } from "../utils/ffmpeg"
import { formatMmSs } from "../utils/format-mm-ss"
import { curateVisualFrameCandidates } from "./curate-visual-frame-candidates"
import {
  extractPreviewFrames,
  loadPreviewFramesManifest,
  writePreviewFramesManifest,
} from "./extract-preview-frames"
import { formatFrameId, frameImageFileName } from "./format-frame-id"
import { frameCurationPath } from "./frame-curation-artifacts"
import { mergeFrameCandidates } from "./merge-frame-candidates"
import { planVisualFrameCandidates } from "./plan-visual-frame-candidates"
import { artifactPaths } from "./process-stage-artifacts"
import { manifestToTimelineEvents } from "./visual-frame-timeline"
import { DEFAULT_VISUAL_FRAMES_CONFIG, type VisualFramesConfig } from "./visual-frames-config"

export type ExtractVisualFramesInput = {
  meetingId: string
  meetingPath: string
  meetingTitle?: string
  videoPath: string
  transcript: SpeakerTranscript
  timeline?: MeetingTimeline
  durationMs?: number
  runCommand(command: string[]): Promise<void>
  config?: VisualFramesConfig
  presentationConfig?: ResolvedPresentationConfig
  visionProvider?: VisionLlmProvider
  skipPreview?: boolean
  skipCuration?: boolean
}

export type ExtractVisualFramesResult = {
  manifest: VisualFramesManifest
  timelineEvents: ReturnType<typeof manifestToTimelineEvents>
  curation?: FrameCuration
}

export function visualFramesDir(meetingPath: string): string {
  return join(meetingPath, "analysis", "frames")
}

export function visualFramesManifestPath(meetingPath: string): string {
  return artifactPaths(meetingPath).framesManifestPath
}

export async function extractVisualFrames(input: ExtractVisualFramesInput): Promise<ExtractVisualFramesResult> {
  const visualConfig = input.config ?? DEFAULT_VISUAL_FRAMES_CONFIG
  const presentationConfig = input.presentationConfig ?? resolvePresentationConfig()
  const heuristicCandidates = planVisualFrameCandidates({
    transcript: input.transcript,
    timeline: input.timeline,
    durationMs: input.durationMs,
    config: visualConfig,
  })

  let curation: FrameCuration | undefined
  let finalCandidates = heuristicCandidates

  if (presentationConfig.curator.enabled && input.visionProvider) {
    curation = await runFrameCuration({
      input,
      presentationConfig,
      heuristicCandidates,
    })
    if (curation) {
      finalCandidates = mergeFrameCandidates({
        heuristic: heuristicCandidates,
        curation,
        config: visualConfig,
      })
    }
  }

  const framesDir = visualFramesDir(input.meetingPath)
  await mkdir(framesDir, { recursive: true })

  const frames: VisualFrameRecord[] = []

  for (const candidate of finalCandidates) {
    const frameId = formatFrameId(candidate.startMs)
    const fileName = frameImageFileName(frameId)
    const absolutePath = join(framesDir, fileName)
    const relativePath = join("frames", fileName)

    await input.runCommand(
      buildExtractJpegFrameAtCommand({
        inputPath: input.videoPath,
        outputPath: absolutePath,
        timestampMs: candidate.startMs,
      }),
    )

    const caption = buildFrameCaption(candidate.captionHint, input.transcript, candidate.startMs)
    const record: VisualFrameRecord = {
      id: frameId,
      startMs: candidate.startMs,
      path: relativePath,
      trigger: candidate.trigger,
      caption,
      linkedTranscriptId: candidate.linkedTranscriptId,
    }
    frames.push(record)
  }

  const manifest: VisualFramesManifest = {
    meetingId: input.meetingId,
    frames,
    extractedAt: new Date().toISOString(),
  }

  return { manifest, timelineEvents: manifestToTimelineEvents(manifest), curation }
}

async function runFrameCuration(input: {
  input: ExtractVisualFramesInput
  presentationConfig: ResolvedPresentationConfig
  heuristicCandidates: ReturnType<typeof planVisualFrameCandidates>
}): Promise<FrameCuration | undefined> {
  const { input: extractInput, presentationConfig, heuristicCandidates } = input
  const visionProvider = extractInput.visionProvider
  if (!visionProvider) return undefined

  if (!extractInput.skipCuration) {
    const existing = await loadFrameCuration(extractInput.meetingPath)
    if (existing) return existing
  }

  let previewManifest = extractInput.skipPreview ? undefined : await loadPreviewFramesManifest(extractInput.meetingPath)
  if (!previewManifest) {
    previewManifest = await extractPreviewFrames({
      meetingId: extractInput.meetingId,
      meetingPath: extractInput.meetingPath,
      videoPath: extractInput.videoPath,
      durationMs: extractInput.durationMs,
      runCommand: extractInput.runCommand,
      config: presentationConfig.curator,
    })
    await writePreviewFramesManifest(extractInput.meetingPath, previewManifest)
  }

  if (previewManifest.frames.length === 0) return undefined

  const curation = await curateVisualFrameCandidates({
    meetingId: extractInput.meetingId,
    meetingPath: extractInput.meetingPath,
    meetingTitle: extractInput.meetingTitle ?? extractInput.meetingId,
    transcript: extractInput.transcript,
    previewManifest,
    heuristicCandidates,
    config: presentationConfig,
    visionProvider,
  })

  await Bun.write(frameCurationPath(extractInput.meetingPath), JSON.stringify(curation, null, 2))
  return curation
}

async function loadFrameCuration(meetingPath: string): Promise<FrameCuration | undefined> {
  const file = Bun.file(frameCurationPath(meetingPath))
  if (!(await file.exists())) return undefined
  return file.json() as Promise<FrameCuration>
}

function buildFrameCaption(hint: string | undefined, transcript: SpeakerTranscript, startMs: number): string {
  if (hint) return hint
  const segment = transcript.segments.find((row) => startMs >= row.startMs && startMs <= (row.endMs ?? row.startMs))
  if (!segment) return `Frame at ${formatMmSs(startMs)}`
  const text = segment.text.trim().replace(/\s+/g, " ")
  if (text.length <= 140) return text
  return `${text.slice(0, 139)}…`
}
