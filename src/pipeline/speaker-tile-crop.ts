import type { SpeakerTranscript } from "../domain/transcript"
import type { SpeakerVideoClipPlan } from "./segment-speaker-video"

export type CropRectangle = {
  x: number
  y: number
  width: number
  height: number
}

export type TileTrack = {
  id: string
  startMs: number
  endMs: number
  rect: CropRectangle
  confidence: number
  method?: "static_grid" | "sampled_frame"
  fallbackReason?: CropFallbackReason
  sampledFrameCount?: number
}

export type CropFallbackReason = "disabled" | "no_tile" | "low_confidence" | "layout_change" | "visual_ambiguity"

export type SpeakerTileAssignment = {
  clipId: string
  speakerId: string
  tileId?: string
  confidence: number
  fallbackReason?: CropFallbackReason
  scores?: Array<{ tileId: string; score: number; reason: "active_border" | "motion" | "speaker_order" }>
}

export type CropPlan = {
  clipId: string
  mode: "crop" | "full_frame"
  rect?: CropRectangle
  confidence: number
  fallbackReason?: SpeakerTileAssignment["fallbackReason"]
}

export type ActiveSpeakerCropConfig = {
  enabled: boolean
  confidenceThreshold: number
  cropPaddingPx: number
  tileSampleFps: number
}

export type SampledFrame = {
  path?: string
  timestampMs: number
  width: number
  height: number
  pixels: Uint8Array
}

export function detectStaticGalleryTiles(input: {
  width: number
  height: number
  durationMs: number
  speakerCount: number
  paddingPx?: number
}): TileTrack[] {
  if (input.width <= 0 || input.height <= 0 || input.speakerCount <= 1) return []

  const columns = Math.ceil(Math.sqrt(input.speakerCount))
  const rows = Math.ceil(input.speakerCount / columns)
  const tileWidth = Math.floor(input.width / columns)
  const tileHeight = Math.floor(input.height / rows)
  const padding = input.paddingPx ?? 0

  return Array.from({ length: input.speakerCount }, (_, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    return {
      id: `tile_${index + 1}`,
      startMs: 0,
      endMs: input.durationMs,
      rect: clampRect({
        x: column * tileWidth + padding,
        y: row * tileHeight + padding,
        width: tileWidth - (padding * 2),
        height: tileHeight - (padding * 2),
      }, input.width, input.height),
      confidence: 0.7,
      method: "static_grid",
    }
  })
}

export function detectSampledGalleryTiles(input: {
  frames: SampledFrame[]
  speakerCount: number
  paddingPx?: number
}): TileTrack[] {
  const detections = input.frames.flatMap((frame) => detectFrameTiles(frame, input.speakerCount, input.paddingPx ?? 0))
  return detections.map((tile) => ({ ...tile, sampledFrameCount: input.frames.length }))
}

export function assignSpeakerTiles(input: {
  clips: SpeakerVideoClipPlan[]
  transcript: SpeakerTranscript
  tileTracks: TileTrack[]
  confidenceThreshold: number
  frames?: SampledFrame[]
}): SpeakerTileAssignment[] {
  const speakerIds = input.transcript.speakers.map((speaker) => speaker.id)
  const fallbackReason = input.tileTracks.length === 0 ? "no_tile" : "low_confidence"

  return input.clips.map((clip) => {
    const scoredTiles = scoreTilesForClip({ clip, tiles: input.tileTracks, frames: input.frames ?? [] })
    const speakerIndex = speakerIds.indexOf(clip.speakerId)
    const fallbackTile = speakerIndex >= 0 ? input.tileTracks[speakerIndex] : undefined
    const tile = scoredTiles[0]?.tile ?? fallbackTile
    const confidence = scoredTiles[0]?.confidence ?? tile?.confidence ?? 0
    const scores = scoredTiles.map((score) => ({ tileId: score.tile.id, score: score.confidence, reason: score.reason }))
    if (!tile || confidence < input.confidenceThreshold) {
      return { clipId: clip.id, speakerId: clip.speakerId, confidence, fallbackReason, scores }
    }
    return { clipId: clip.id, speakerId: clip.speakerId, tileId: tile.id, confidence, scores }
  })
}

export function buildCropPlans(input: {
  assignments: SpeakerTileAssignment[]
  tileTracks: TileTrack[]
}): CropPlan[] {
  const tilesById = new Map(input.tileTracks.map((tile) => [tile.id, tile]))
  return input.assignments.map((assignment) => {
    const tile = assignment.tileId ? tilesById.get(assignment.tileId) : undefined
    if (!tile) {
      return {
        clipId: assignment.clipId,
        mode: "full_frame",
        confidence: assignment.confidence,
        fallbackReason: assignment.fallbackReason ?? "no_tile",
      }
    }
    return { clipId: assignment.clipId, mode: "crop", rect: tile.rect, confidence: assignment.confidence }
  })
}

function clampRect(rect: CropRectangle, width: number, height: number): CropRectangle {
  const x = Math.max(0, Math.min(rect.x, width - 1))
  const y = Math.max(0, Math.min(rect.y, height - 1))
  return {
    x,
    y,
    width: Math.max(2, Math.min(rect.width, width - x)),
    height: Math.max(2, Math.min(rect.height, height - y)),
  }
}

function detectFrameTiles(frame: SampledFrame, speakerCount: number, padding: number): TileTrack[] {
  const layout = chooseLayout(frame, speakerCount)
  if (!layout) return []
  const rects = buildLayoutRects(frame.width, frame.height, layout.columns, layout.rows, padding)
  return rects.map((rect, index) => ({
    id: `tile_${index + 1}`,
    startMs: frame.timestampMs,
    endMs: frame.timestampMs,
    rect,
    confidence: layout.confidence,
    method: "sampled_frame",
  }))
}

function chooseLayout(frame: SampledFrame, speakerCount: number): { columns: number; rows: number; confidence: number } | undefined {
  const candidates = [
    { columns: 2, rows: 1 },
    { columns: 1, rows: 2 },
    { columns: 2, rows: 2 },
    { columns: 3, rows: 3 },
  ].filter((candidate) => candidate.columns * candidate.rows >= speakerCount && speakerCount > 1)
  const scored = candidates.map((candidate) => ({
    ...candidate,
    confidence: scoreGrid(frame, candidate.columns, candidate.rows),
  })).sort((a, b) => b.confidence - a.confidence)
  return scored[0] && scored[0].confidence >= 0.72 ? scored[0] : undefined
}

function scoreGrid(frame: SampledFrame, columns: number, rows: number): number {
  const verticalScores = Array.from({ length: columns - 1 }, (_, index) => scoreVerticalBoundary(frame, Math.round((frame.width * (index + 1)) / columns)))
  const horizontalScores = Array.from({ length: rows - 1 }, (_, index) => scoreHorizontalBoundary(frame, Math.round((frame.height * (index + 1)) / rows)))
  const scores = [...verticalScores, ...horizontalScores]
  if (scores.length === 0) return 0
  return scores.reduce((sum, score) => sum + score, 0) / scores.length
}

function scoreVerticalBoundary(frame: SampledFrame, x: number): number {
  const samples = Array.from({ length: frame.height }, (_, y) => brightnessAt(frame, x, y))
  return gutterScore(samples)
}

function scoreHorizontalBoundary(frame: SampledFrame, y: number): number {
  const samples = Array.from({ length: frame.width }, (_, x) => brightnessAt(frame, x, y))
  return gutterScore(samples)
}

function gutterScore(values: number[]): number {
  const average = values.reduce((sum, value) => sum + value, 0) / values.length
  if (average < 35) return 0.9
  if (average < 60) return 0.75
  return 0
}

function buildLayoutRects(width: number, height: number, columns: number, rows: number, padding: number): CropRectangle[] {
  const tileWidth = Math.floor(width / columns)
  const tileHeight = Math.floor(height / rows)
  return Array.from({ length: columns * rows }, (_, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    return clampRect({
      x: column * tileWidth + padding,
      y: row * tileHeight + padding,
      width: tileWidth - (padding * 2),
      height: tileHeight - (padding * 2),
    }, width, height)
  })
}

function scoreTilesForClip(input: {
  clip: SpeakerVideoClipPlan
  tiles: TileTrack[]
  frames: SampledFrame[]
}): Array<{ tile: TileTrack; confidence: number; reason: "active_border" | "motion" | "speaker_order" }> {
  const frames = input.frames.filter((frame) => frame.timestampMs >= input.clip.sourceStartMs && frame.timestampMs <= input.clip.sourceEndMs)
  if (frames.length === 0) return []
  const borderScores = input.tiles.map((tile) => ({ tile, confidence: activeBorderScore(frames, tile.rect), reason: "active_border" as const }))
  const bestBorder = borderScores.toSorted((a, b) => b.confidence - a.confidence)[0]
  if (bestBorder && bestBorder.confidence >= 0.78) return borderScores.toSorted((a, b) => b.confidence - a.confidence)
  return input.tiles.map((tile) => ({ tile, confidence: motionScore(frames, tile.rect), reason: "motion" as const })).toSorted((a, b) => b.confidence - a.confidence)
}

function activeBorderScore(frames: SampledFrame[], rect: CropRectangle): number {
  const scores = frames.map((frame) => {
    const points = borderPoints(rect, frame.width, frame.height)
    const green = points.filter(([x, y]) => {
      const offset = ((y * frame.width) + x) * 3
      return frame.pixels[offset + 1] > 150 && frame.pixels[offset + 1] > frame.pixels[offset] * 1.4 && frame.pixels[offset + 1] > frame.pixels[offset + 2] * 1.4
    }).length
    return points.length === 0 ? 0 : green / points.length
  })
  const average = scores.reduce((sum, score) => sum + score, 0) / Math.max(scores.length, 1)
  return Math.min(0.95, average * 3)
}

function motionScore(frames: SampledFrame[], rect: CropRectangle): number {
  if (frames.length < 2) return 0
  let total = 0
  let count = 0
  for (let index = 1; index < frames.length; index++) {
    const previous = frames[index - 1]
    const current = frames[index]
    for (const [x, y] of sampleRectPoints(rect, current.width, current.height)) {
      total += Math.abs(brightnessAt(current, x, y) - brightnessAt(previous, x, y))
      count++
    }
  }
  const averageDelta = count === 0 ? 0 : total / count
  return Math.min(0.85, averageDelta / 45)
}

function borderPoints(rect: CropRectangle, width: number, height: number): Array<[number, number]> {
  const points: Array<[number, number]> = []
  const step = Math.max(1, Math.floor(Math.min(rect.width, rect.height) / 20))
  for (let x = rect.x; x < rect.x + rect.width; x += step) {
    points.push([clampCoordinate(x, width), clampCoordinate(rect.y, height)])
    points.push([clampCoordinate(x, width), clampCoordinate(rect.y + rect.height - 1, height)])
  }
  for (let y = rect.y; y < rect.y + rect.height; y += step) {
    points.push([clampCoordinate(rect.x, width), clampCoordinate(y, height)])
    points.push([clampCoordinate(rect.x + rect.width - 1, width), clampCoordinate(y, height)])
  }
  return points
}

function sampleRectPoints(rect: CropRectangle, width: number, height: number): Array<[number, number]> {
  const points: Array<[number, number]> = []
  const startX = rect.x + Math.floor(rect.width * 0.25)
  const endX = rect.x + Math.floor(rect.width * 0.75)
  const startY = rect.y + Math.floor(rect.height * 0.25)
  const endY = rect.y + Math.floor(rect.height * 0.75)
  const stepX = Math.max(1, Math.floor((endX - startX) / 8))
  const stepY = Math.max(1, Math.floor((endY - startY) / 8))
  for (let y = startY; y <= endY; y += stepY) {
    for (let x = startX; x <= endX; x += stepX) {
      points.push([clampCoordinate(x, width), clampCoordinate(y, height)])
    }
  }
  return points
}

function brightnessAt(frame: SampledFrame, x: number, y: number): number {
  const offset = ((clampCoordinate(y, frame.height) * frame.width) + clampCoordinate(x, frame.width)) * 3
  return (frame.pixels[offset] + frame.pixels[offset + 1] + frame.pixels[offset + 2]) / 3
}

function clampCoordinate(value: number, limit: number): number {
  return Math.max(0, Math.min(Math.round(value), limit - 1))
}
