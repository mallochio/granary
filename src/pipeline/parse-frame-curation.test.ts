import { describe, expect, test } from "bun:test"

import { parseFrameCuration } from "./parse-frame-curation"

describe("parseFrameCuration", () => {
  test("parses fenced JSON", () => {
    const result = parseFrameCuration(
      '```json\n{"selected":[{"startMs":45000,"reason":"New slide","source":"curator"}]}\n```',
      { meetingId: "m1", model: "demo", previewFrameCount: 3 },
    )

    expect(result.selected).toHaveLength(1)
    expect(result.selected[0]?.startMs).toBe(45_000)
  })
})
