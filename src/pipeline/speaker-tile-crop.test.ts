import { describe, expect, test } from "bun:test"

import { assignSpeakerTiles, buildCropPlans, detectStaticGalleryTiles } from "./speaker-tile-crop"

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
})
