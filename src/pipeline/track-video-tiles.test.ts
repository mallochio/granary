import { describe, expect, test } from "bun:test"

import { trackVideoTiles } from "./track-video-tiles"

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
})
