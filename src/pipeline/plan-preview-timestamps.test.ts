import { describe, expect, test } from "bun:test"

import { planPreviewTimestamps } from "./plan-preview-timestamps"

describe("planPreviewTimestamps", () => {
  test("samples at fixed intervals up to max frames", () => {
    expect(planPreviewTimestamps({ durationMs: 200_000, intervalMs: 45_000, maxFrames: 10 })).toEqual([
      0, 45_000, 90_000, 135_000, 180_000,
    ])
  })

  test("returns empty for invalid input", () => {
    expect(planPreviewTimestamps({ durationMs: 0, intervalMs: 45_000, maxFrames: 10 })).toEqual([])
  })
})
