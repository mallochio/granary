import { mkdir, readdir, rm } from "node:fs/promises"
import { join } from "node:path"

import type { SpeakerTranscript } from "../domain/transcript"
import { buildSampleVideoFrameAtCommand, buildSampleVideoFramesCommand } from "../utils/ffmpeg"
import type { FfprobeRunner } from "../utils/ffprobe-runner"
import type { SpeakerVideoClipPlan } from "./segment-speaker-video"
import { type SampledFrame, type TileTrack, detectSampledGalleryTiles, detectStaticGalleryTiles } from "./speaker-tile-crop"

export type VideoTileDetectionResult = {
  tiles: TileTrack[]
  frames: SampledFrame[]
  method: "sampled_frame" | "static_grid" | "none"
  confidence: number
  fallbackReason?: "no_tile" | "visual_ambiguity"
  sampledFrameCount: number
}

export async function detectVideoTiles(input: {
  videoPath: string
  transcript: SpeakerTranscript
  ffprobe: FfprobeRunner
  runCommand?: (command: string[]) => Promise<void>
  framesPath?: string
  cropPaddingPx: number
  tileSampleFps?: number
  clips?: SpeakerVideoClipPlan[]
}): Promise<VideoTileDetectionResult> {
  const media = await input.ffprobe(input.videoPath).catch(() => null)
  if (!media?.width || !media.height || !media.durationMs) return emptyDetection("no_tile")
  if (input.runCommand && input.framesPath) {
    const frames = await sampleFrames({
      videoPath: input.videoPath,
      framesPath: input.framesPath,
      runCommand: input.runCommand,
      fps: input.tileSampleFps ?? 1,
      durationMs: media.durationMs,
      clips: input.clips ?? [],
    })
    const sampledTiles = detectSampledGalleryTiles({
      frames,
      speakerCount: input.transcript.speakers.length,
      paddingPx: input.cropPaddingPx,
    })
    if (sampledTiles.length > 0) {
      return {
        tiles: sampledTiles,
        frames,
        method: "sampled_frame",
        confidence: sampledTiles.reduce((max, tile) => Math.max(max, tile.confidence), 0),
        sampledFrameCount: frames.length,
      }
    }
    if (frames.length > 0) return { ...emptyDetection("visual_ambiguity"), frames, sampledFrameCount: frames.length }
  }
  const tiles = detectStaticGalleryTiles({
    width: media.width,
    height: media.height,
    durationMs: media.durationMs,
    speakerCount: input.transcript.speakers.length,
    paddingPx: input.cropPaddingPx,
  })
  return {
    tiles,
    frames: [],
    method: tiles.length > 0 ? "static_grid" : "none",
    confidence: tiles.reduce((max, tile) => Math.max(max, tile.confidence), 0),
    fallbackReason: tiles.length > 0 ? undefined : "no_tile",
    sampledFrameCount: 0,
  }
}

async function sampleFrames(input: {
  videoPath: string
  framesPath: string
  runCommand: (command: string[]) => Promise<void>
  fps: number
  durationMs: number
  clips: SpeakerVideoClipPlan[]
}): Promise<SampledFrame[]> {
  await rm(input.framesPath, { recursive: true, force: true })
  await mkdir(input.framesPath, { recursive: true })
  if (input.clips.length > 0) return sampleClipFrames(input)
  const pattern = join(input.framesPath, "frame_%04d.ppm")
  await input.runCommand(buildSampleVideoFramesCommand({
    inputPath: input.videoPath,
    outputPattern: pattern,
    fps: input.fps,
    maxFrames: Math.max(1, Math.min(12, Math.ceil((input.durationMs / 1000) * input.fps))),
  })).catch(() => {})
  const files = (await readdir(input.framesPath).catch(() => [])).filter((file) => file.endsWith(".ppm")).toSorted()
  return Promise.all(files.map(async (file, index) => parsePpmFrame(join(input.framesPath, file), Math.round((index * 1000) / input.fps))))
}

async function sampleClipFrames(input: {
  videoPath: string
  framesPath: string
  runCommand: (command: string[]) => Promise<void>
  clips: SpeakerVideoClipPlan[]
}): Promise<SampledFrame[]> {
  const timestamps = uniqueTimestamps(input.clips)
  const frames: SampledFrame[] = []
  for (const [index, timestampMs] of timestamps.entries()) {
    const outputPath = join(input.framesPath, `frame_${String(index + 1).padStart(4, "0")}.ppm`)
    await input.runCommand(buildSampleVideoFrameAtCommand({ inputPath: input.videoPath, outputPath, timestampMs })).catch(() => {})
    if (await Bun.file(outputPath).exists()) frames.push(await parsePpmFrame(outputPath, timestampMs))
  }
  return frames
}

function uniqueTimestamps(clips: SpeakerVideoClipPlan[]): number[] {
  const timestamps = clips.flatMap((clip) => {
    const midpoint = Math.round((clip.sourceStartMs + clip.sourceEndMs) / 2)
    return [clip.sourceStartMs, midpoint, Math.max(clip.sourceStartMs, clip.sourceEndMs - 250)]
  })
  return [...new Set(timestamps)].toSorted((a, b) => a - b).slice(0, 150)
}

async function parsePpmFrame(path: string, timestampMs: number): Promise<SampledFrame> {
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer())
  const tokens: string[] = []
  let cursor = 0
  while (tokens.length < 4 && cursor < bytes.length) {
    while (bytes[cursor] === 35) {
      while (cursor < bytes.length && bytes[cursor] !== 10) cursor++
    }
    while (cursor < bytes.length && bytes[cursor] <= 32) cursor++
    const start = cursor
    while (cursor < bytes.length && bytes[cursor] > 32) cursor++
    if (start < cursor) tokens.push(new TextDecoder().decode(bytes.slice(start, cursor)))
  }
  while (cursor < bytes.length && bytes[cursor] <= 32) cursor++
  if (tokens[0] !== "P6") throw new Error(`unsupported frame format: ${path}`)
  return {
    path,
    timestampMs,
    width: Number(tokens[1]),
    height: Number(tokens[2]),
    pixels: bytes.slice(cursor),
  }
}

function emptyDetection(fallbackReason: "no_tile" | "visual_ambiguity"): VideoTileDetectionResult {
  return { tiles: [], frames: [], method: "none", confidence: 0, fallbackReason, sampledFrameCount: 0 }
}
