import { describe, expect, test } from "bun:test"

import { rectangleIoU, trackVideoTiles } from "./track-video-tiles"

describe("trackVideoTiles", () => {
  test("rounds tile rectangles for stable crop commands", () => {
    expect(trackVideoTiles([{
      id: "tile_1",
      startMs: 0,
      endMs: 1000,
      confidence: 0.7,
      rect: { x: 1.4, y: 2.6, width: 300.2, height: 200.8 },
    }])[0].rect).toEqual({ x: 1, y: 3, width: 300, height: 201 })
  })

  test("splits tracks when layout changes", () => {
    const tracks = trackVideoTiles([
      { id: "tile_1", startMs: 0, endMs: 0, confidence: 0.9, rect: { x: 0, y: 0, width: 100, height: 100 } },
      { id: "tile_1", startMs: 1000, endMs: 1000, confidence: 0.9, rect: { x: 200, y: 0, width: 100, height: 100 } },
    ])

    expect(tracks).toHaveLength(2)
    expect(tracks.map((track) => track.id)).toEqual(["tile_1_1", "tile_1_2"])
  })

  test("computes rectangle intersection over union", () => {
    expect(rectangleIoU(
      { x: 0, y: 0, width: 100, height: 100 },
      { x: 50, y: 0, width: 100, height: 100 },
    )).toBeCloseTo(1 / 3)
  })
})
