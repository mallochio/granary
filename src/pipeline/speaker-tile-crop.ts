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
}

export type SpeakerTileAssignment = {
  clipId: string
  speakerId: string
  tileId?: string
  confidence: number
  fallbackReason?: "disabled" | "no_tile" | "low_confidence"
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
    }
  })
}

export function assignSpeakerTiles(input: {
  clips: SpeakerVideoClipPlan[]
  transcript: SpeakerTranscript
  tileTracks: TileTrack[]
  confidenceThreshold: number
}): SpeakerTileAssignment[] {
  const speakerIds = input.transcript.speakers.map((speaker) => speaker.id)
  const fallbackReason = input.tileTracks.length === 0 ? "no_tile" : "low_confidence"

  return input.clips.map((clip) => {
    const speakerIndex = speakerIds.indexOf(clip.speakerId)
    const tile = speakerIndex >= 0 ? input.tileTracks[speakerIndex] : undefined
    const confidence = tile?.confidence ?? 0
    if (!tile || confidence < input.confidenceThreshold) {
      return { clipId: clip.id, speakerId: clip.speakerId, confidence, fallbackReason }
    }
    return { clipId: clip.id, speakerId: clip.speakerId, tileId: tile.id, confidence }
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
