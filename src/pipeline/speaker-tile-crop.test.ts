import { describe, expect, test } from "bun:test"

import { type SampledFrame, assignSpeakerTiles, buildCropPlans, detectSampledGalleryTiles, detectStaticGalleryTiles } from "./speaker-tile-crop"

describe("speaker tile crop planning", () => {
  test("detects a static gallery grid from media geometry", () => {
    const tiles = detectStaticGalleryTiles({
      width: 1280,
      height: 720,
      durationMs: 60_000,
      speakerCount: 4,
      paddingPx: 8,
    })

    expect(tiles).toHaveLength(4)
    expect(tiles[0].rect).toEqual({ x: 8, y: 8, width: 624, height: 344 })
    expect(tiles[3].rect).toEqual({ x: 648, y: 368, width: 624, height: 344 })
  })

  test("assigns speakers to tiles and creates crop plans above threshold", () => {
    const tiles = detectStaticGalleryTiles({ width: 1000, height: 500, durationMs: 10_000, speakerCount: 2 })
    const clips = [
      { id: "clip_a", speakerId: "speaker_a", sourceStartMs: 0, sourceEndMs: 3000, durationMs: 3000, reason: "speaker_turn" as const, containsSingleExpectedSpeaker: true, qualityWarnings: [] },
      { id: "clip_b", speakerId: "speaker_b", sourceStartMs: 3000, sourceEndMs: 6000, durationMs: 3000, reason: "speaker_turn" as const, containsSingleExpectedSpeaker: true, qualityWarnings: [] },
    ]
    const assignments = assignSpeakerTiles({
      clips,
      tileTracks: tiles,
      confidenceThreshold: 0.65,
      transcript: {
        speakers: [
          { id: "speaker_a", label: "A", source: "diarization" },
          { id: "speaker_b", label: "B", source: "diarization" },
        ],
        segments: [],
      },
    })

    expect(assignments.map((assignment) => assignment.tileId)).toEqual(["tile_1", "tile_2"])
    expect(buildCropPlans({ assignments, tileTracks: tiles }).map((plan) => plan.mode)).toEqual(["crop", "crop"])
  })

  test("falls back when tile confidence is too low", () => {
    const tiles = detectStaticGalleryTiles({ width: 1000, height: 500, durationMs: 10_000, speakerCount: 2 })
    const assignments = assignSpeakerTiles({
      clips: [{ id: "clip_a", speakerId: "speaker_a", sourceStartMs: 0, sourceEndMs: 3000, durationMs: 3000, reason: "speaker_turn", containsSingleExpectedSpeaker: true, qualityWarnings: [] }],
      tileTracks: tiles,
      confidenceThreshold: 0.95,
      transcript: { speakers: [{ id: "speaker_a", label: "A", source: "diarization" }], segments: [] },
    })

    expect(buildCropPlans({ assignments, tileTracks: tiles })[0]).toMatchObject({
      mode: "full_frame",
      fallbackReason: "low_confidence",
    })
  })

  test("detects side-by-side tiles from sampled frame gutters", () => {
    const tiles = detectSampledGalleryTiles({
      frames: [sampleFrame({ width: 100, height: 50, gutters: { vertical: [50] } })],
      speakerCount: 2,
      paddingPx: 2,
    })

    expect(tiles).toHaveLength(2)
    expect(tiles[0]).toMatchObject({ rect: { x: 2, y: 2, width: 46, height: 46 }, method: "sampled_frame" })
    expect(tiles[1].rect.x).toBe(52)
  })

  test("detects 2x2 and 3x3 layouts from sampled frame gutters", () => {
    const twoByTwo = detectSampledGalleryTiles({
      frames: [sampleFrame({ width: 120, height: 80, gutters: { vertical: [60], horizontal: [40] } })],
      speakerCount: 4,
    })
    const threeByThree = detectSampledGalleryTiles({
      frames: [sampleFrame({ width: 90, height: 90, gutters: { vertical: [30, 60], horizontal: [30, 60] } })],
      speakerCount: 9,
    })

    expect(twoByTwo).toHaveLength(4)
    expect(threeByThree).toHaveLength(9)
  })

  test("uses active-speaker border scoring before speaker order", () => {
    const tiles = detectStaticGalleryTiles({ width: 100, height: 50, durationMs: 10_000, speakerCount: 2 })
    const assignments = assignSpeakerTiles({
      clips: [{ id: "clip_a", speakerId: "speaker_a", sourceStartMs: 0, sourceEndMs: 3000, durationMs: 3000, reason: "speaker_turn", containsSingleExpectedSpeaker: true, qualityWarnings: [] }],
      tileTracks: tiles,
      confidenceThreshold: 0.65,
      transcript: { speakers: [{ id: "speaker_a", label: "A", source: "diarization" }], segments: [] },
      frames: [sampleFrame({ width: 100, height: 50, gutters: { vertical: [50] }, greenBorderRect: tiles[1].rect })],
    })

    expect(assignments[0].tileId).toBe("tile_2")
    expect(assignments[0].scores?.[0]?.reason).toBe("active_border")
  })
})

function sampleFrame(input: {
  width: number
  height: number
  gutters?: { vertical?: number[]; horizontal?: number[] }
  greenBorderRect?: { x: number; y: number; width: number; height: number }
}): SampledFrame {
  const pixels = new Uint8Array(input.width * input.height * 3)
  for (let index = 0; index < pixels.length; index += 3) {
    pixels[index] = 120
    pixels[index + 1] = 120
    pixels[index + 2] = 120
  }
  for (const x of input.gutters?.vertical ?? []) {
    for (let y = 0; y < input.height; y++) setPixel(pixels, input.width, x, y, 0, 0, 0)
  }
  for (const y of input.gutters?.horizontal ?? []) {
    for (let x = 0; x < input.width; x++) setPixel(pixels, input.width, x, y, 0, 0, 0)
  }
  if (input.greenBorderRect) {
    const rect = input.greenBorderRect
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      setPixel(pixels, input.width, x, rect.y, 0, 220, 0)
      setPixel(pixels, input.width, x, rect.y + rect.height - 1, 0, 220, 0)
    }
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      setPixel(pixels, input.width, rect.x, y, 0, 220, 0)
      setPixel(pixels, input.width, rect.x + rect.width - 1, y, 0, 220, 0)
    }
  }
  return { timestampMs: 0, width: input.width, height: input.height, pixels }
}

function setPixel(pixels: Uint8Array, width: number, x: number, y: number, red: number, green: number, blue: number) {
  const offset = ((y * width) + x) * 3
  pixels[offset] = red
  pixels[offset + 1] = green
  pixels[offset + 2] = blue
}
