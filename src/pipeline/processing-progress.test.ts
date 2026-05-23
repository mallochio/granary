import { describe, expect, test } from "bun:test"

import { computeProcessingProgress, formatProcessingProgress } from "./processing-progress"

describe("processing progress", () => {
  test("computes percent from completed stages", () => {
    const progress = computeProcessingProgress([
      { stage: "extracting_audio", status: "completed", timestamp: "t1" },
      { stage: "transcribing", status: "completed", timestamp: "t2" },
      { stage: "segmenting_video", status: "started", timestamp: "t3" },
    ])
    expect(progress.percent).toBeGreaterThan(0)
    expect(progress.currentStage).toBe("segmenting_video")
  })

  test("formats human readable progress", () => {
    const text = formatProcessingProgress({ percent: 42, currentStage: "transcribing", completedStages: 2, totalStages: 7 })
    expect(text).toContain("42%")
    expect(text).toContain("transcribing")
  })
})
