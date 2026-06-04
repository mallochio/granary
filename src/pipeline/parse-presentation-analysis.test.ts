import { describe, expect, test } from "bun:test"

import { parsePresentationAnalysis } from "./parse-presentation-analysis"

describe("parsePresentationAnalysis", () => {
  test("parses JSON block from model output", () => {
    const analysis = parsePresentationAnalysis(
      '```json\n{"deckSummary":"Q3 plan","slideCount":1,"slides":[{"slideIndex":0,"frameId":"f_00_10_000","startMs":10000,"summary":"Revenue chart","chartDescriptions":["Upward trend"],"keyMetrics":["12%"]}]}\n```',
      { meetingId: "m1", segmentId: "pres_1", startMs: 0, endMs: 60_000, model: "demo" },
    )

    expect(analysis.deckSummary).toBe("Q3 plan")
    expect(analysis.slides[0].keyMetrics).toEqual(["12%"])
  })
})
