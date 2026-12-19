import { describe, expect, test } from "bun:test"

import { computeProcessingProgress, formatProcessingProgress } from "./processing-progress"

describe("processing progress", () => {
  test("computes percent from completed stages", () => {
    const progress = computeProcessingProgress([
      { stage: "extracting_audio", status: "completed", timestamp: "t1" },
      { stage: "transcribing", status: "completed", timestamp: "t2" },
      { stage: "synthesizing_timeline", status: "started", timestamp: "t3" },
    ])
    expect(progress).toEqual({ percent: 40, currentStage: "synthesizing_timeline", completedStages: 2, totalStages: 5 })
  })

  test("ignores stages from logs written by older versions", () => {
    const progress = computeProcessingProgress([
      { stage: "transcribing", status: "completed", timestamp: "t1" },
      { stage: "analyzing_social", status: "completed", timestamp: "t2" },
    ])
    expect(progress.completedStages).toBe(1)
    expect(progress.totalStages).toBe(5)
  })

  test("formats human readable progress", () => {
    const text = formatProcessingProgress({ percent: 42, currentStage: "transcribing", completedStages: 2, totalStages: 5 })
    expect(text).toContain("42%")
    expect(text).toContain("transcribing")
  })
})
