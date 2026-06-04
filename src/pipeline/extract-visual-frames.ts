import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import type { MeetingTimeline } from "../domain/timeline"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFrameRecord, VisualFramesManifest } from "../domain/visual-frame"
import { formatMmSs } from "../utils/format-mm-ss"
import { buildExtractJpegFrameAtCommand } from "../utils/ffmpeg"
import { formatFrameId, frameImageFileName } from "./format-frame-id"
import { planVisualFrameCandidates } from "./plan-visual-frame-candidates"
import { manifestToTimelineEvents } from "./visual-frame-timeline"
import { artifactPaths } from "./process-stage-artifacts"
import { DEFAULT_VISUAL_FRAMES_CONFIG, type VisualFramesConfig } from "./visual-frames-config"

export type ExtractVisualFramesInput = {
  meetingId: string
  meetingPath: string
  videoPath: string
  transcript: SpeakerTranscript
  timeline?: MeetingTimeline
  durationMs?: number
  runCommand(command: string[]): Promise<void>
  config?: VisualFramesConfig
}

export type ExtractVisualFramesResult = {
  manifest: VisualFramesManifest
  timelineEvents: ReturnType<typeof manifestToTimelineEvents>
}

export function visualFramesDir(meetingPath: string): string {
  return join(meetingPath, "analysis", "frames")
}

export function visualFramesManifestPath(meetingPath: string): string {
  return artifactPaths(meetingPath).framesManifestPath
}

export async function extractVisualFrames(input: ExtractVisualFramesInput): Promise<ExtractVisualFramesResult> {
  const config = input.config ?? DEFAULT_VISUAL_FRAMES_CONFIG
  const candidates = planVisualFrameCandidates({
    transcript: input.transcript,
    timeline: input.timeline,
    durationMs: input.durationMs,
    config,
  })

  const framesDir = visualFramesDir(input.meetingPath)
  await mkdir(framesDir, { recursive: true })

  const frames: VisualFrameRecord[] = []

  for (const candidate of candidates) {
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

  return { manifest, timelineEvents: manifestToTimelineEvents(manifest) }
}

function buildFrameCaption(hint: string | undefined, transcript: SpeakerTranscript, startMs: number): string {
  if (hint) return hint
  const segment = transcript.segments.find((row) => startMs >= row.startMs && startMs <= (row.endMs ?? row.startMs))
  if (!segment) return `Frame at ${formatMmSs(startMs)}`
  const text = segment.text.trim().replace(/\s+/g, " ")
  if (text.length <= 140) return text
  return `${text.slice(0, 139)}…`
}

