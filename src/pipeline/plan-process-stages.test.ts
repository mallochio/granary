import { describe, expect, test } from "bun:test"

import { formatProcessDryRunReport, planProcessStages } from "./plan-process-stages"

describe("planProcessStages", () => {
  test("plans full scratch pipeline for an imported video without artifacts", () => {
    const plan = planProcessStages("/meetings/m1", "scratch", {
      isVideo: true,
      hasAudio: false,
      hasTranscript: false,
      hasNotes: false,
      hasTimeline: false,
    })

    expect(plan).toEqual({
      extractAudio: { wouldRun: true },
      transcribe: { wouldRun: true },
      timeline: { wouldRun: true },
      notes: { wouldRun: true },
      memoryIndex: { wouldRun: false },
    })
  })

  test("skips audio extraction for audio meetings", () => {
    const plan = planProcessStages("/meetings/m1", "scratch", {
      isVideo: false,
      hasAudio: true,
      hasTranscript: false,
      hasNotes: false,
      hasTimeline: false,
    })

    expect(plan.extractAudio.wouldRun).toBe(false)
    expect(plan.transcribe.wouldRun).toBe(true)
  })

  test("from transcript reuses the transcript and existing timeline", () => {
    const plan = planProcessStages("/meetings/m1", "transcript", {
      isVideo: true,
      hasAudio: true,
      hasTranscript: true,
      hasNotes: true,
      hasTimeline: true,
    })

    expect(plan.extractAudio.wouldRun).toBe(false)
    expect(plan.transcribe.wouldRun).toBe(false)
    expect(plan.timeline.wouldRun).toBe(false)
    expect(plan.notes.wouldRun).toBe(false)
  })

  test("from notes only runs missing notes stage", () => {
    const plan = planProcessStages("/meetings/m1", "notes", {
      isVideo: true,
      hasAudio: true,
      hasTranscript: true,
      hasNotes: true,
      hasTimeline: true,
      hasMemoryStore: true,
    })

    expect(plan).toEqual({
      extractAudio: { wouldRun: false },
      transcribe: { wouldRun: false },
      timeline: { wouldRun: false },
      notes: { wouldRun: false },
      memoryIndex: { wouldRun: true },
    })
  })
})

describe("formatProcessDryRunReport", () => {
  test("formats a readable dry-run summary", () => {
    const report = formatProcessDryRunReport("m1", {
      extractAudio: { wouldRun: true },
      transcribe: { wouldRun: false },
      timeline: { wouldRun: true },
      notes: { wouldRun: true },
      memoryIndex: { wouldRun: false },
    })

    expect(report).toBe([
      "Dry run: m1",
      "  extract_audio: run",
      "  transcribe: skip",
      "  timeline: run",
      "  notes: run",
      "  memory_index: skip",
    ].join("\n"))
  })
})
