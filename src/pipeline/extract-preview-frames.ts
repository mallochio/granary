import { mkdir } from "node:fs/promises"
import { join } from "node:path"

import type { ResolvedPresentationConfig } from "../config/presentation-config"
import type { PreviewFramesManifest } from "../domain/frame-curation"
import { buildExtractJpegFrameAtCommand } from "../utils/ffmpeg"
import { formatPreviewFrameId, previewImageFileName } from "./format-preview-frame-id"
import { previewFramesDir, previewFramesManifestPath } from "./frame-curation-artifacts"
import { planPreviewTimestamps } from "./plan-preview-timestamps"

export type ExtractPreviewFramesInput = {
  meetingId: string
  meetingPath: string
  videoPath: string
  durationMs?: number
  runCommand(command: string[]): Promise<void>
  config: ResolvedPresentationConfig["curator"]
}

export async function extractPreviewFrames(input: ExtractPreviewFramesInput): Promise<PreviewFramesManifest> {
  const durationMs = input.durationMs ?? 0
  const timestamps = planPreviewTimestamps({
    durationMs,
    intervalMs: input.config.previewIntervalMs,
    maxFrames: input.config.maxPreviewFrames,
  })

  const framesDir = previewFramesDir(input.meetingPath)
  await mkdir(framesDir, { recursive: true })

  for (const startMs of timestamps) {
    const frameId = formatPreviewFrameId(startMs)
    const fileName = previewImageFileName(frameId)
    const absolutePath = join(framesDir, fileName)

    await input.runCommand(
      buildExtractJpegFrameAtCommand({
        inputPath: input.videoPath,
        outputPath: absolutePath,
        timestampMs: startMs,
        widthPx: input.config.previewWidthPx,
        quality: 4,
      }),
    )
  }

  return {
    meetingId: input.meetingId,
    frames: timestamps.map((startMs) => {
      const frameId = formatPreviewFrameId(startMs)
      return {
        id: frameId,
        startMs,
        path: join("frames", "preview", previewImageFileName(frameId)),
      }
    }),
    extractedAt: new Date().toISOString(),
    intervalMs: input.config.previewIntervalMs,
  }
}

export async function loadPreviewFramesManifest(meetingPath: string): Promise<PreviewFramesManifest | undefined> {
  const path = previewFramesManifestPath(meetingPath)
  const file = Bun.file(path)
  if (!(await file.exists())) return undefined
  return file.json() as Promise<PreviewFramesManifest>
}

export async function writePreviewFramesManifest(meetingPath: string, manifest: PreviewFramesManifest): Promise<void> {
  await Bun.write(previewFramesManifestPath(meetingPath), JSON.stringify(manifest, null, 2))
}
