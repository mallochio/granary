import { describe, expect, test } from "bun:test"

import {
  estimateClipCount,
  formatProcessDryRunReport,
  planProcessStages,
} from "./plan-process-stages"

describe("planProcessStages", () => {
  test("plans full scratch pipeline for video without artifacts", () => {
    const plan = planProcessStages("/meetings/m1", "scratch", {
      isVideo: true,
      hasAudio: false,
      hasTranscript: false,
      hasNotes: false,
      hasTimeline: false,
      hasFramesManifest: false,
      hasPresentationSegments: false,
      hasPresentationDeck: false,
      hasPresentationAnalysis: false,
      durationMs: 60_000,
    })

    expect(plan.extractAudio.wouldRun).toBe(true)
    expect(plan.transcribe.wouldRun).toBe(true)
    expect(plan.social.wouldRun).toBe(true)
    expect(plan.social.clipCountSource).toBe("estimate")
    expect(plan.social.clipCount).toBe(20)
    expect(plan.timeline.wouldRun).toBe(true)
    expect(plan.notes.wouldRun).toBe(true)
    expect(plan.memoryIndex.wouldRun).toBe(false)
  })

  test("uses transcript clip count when transcript exists", () => {
    const plan = planProcessStages("/meetings/m1", "social", {
      isVideo: true,
      hasAudio: true,
      hasTranscript: true,
      hasNotes: false,
      hasTimeline: true,
      hasFramesManifest: false,
      hasPresentationSegments: false,
      hasPresentationDeck: false,
      hasPresentationAnalysis: false,
      transcript: {
        speakers: [{ id: "speaker_a", label: "A" }],
        segments: [
          { id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 8000, text: "Hello" },
          { id: "t2", speakerId: "speaker_a", startMs: 9000, endMs: 16_000, text: "World" },
        ],
      },
    })

    expect(plan.extractAudio.wouldRun).toBe(false)
    expect(plan.transcribe.wouldRun).toBe(false)
    expect(plan.social.wouldRun).toBe(true)
    expect(plan.social.clipCountSource).toBe("transcript")
    expect(plan.social.clipCount).toBe(2)
    expect(plan.notes.wouldRun).toBe(true)
  })

  test("skips social for audio-only meetings", () => {
    const plan = planProcessStages("/meetings/m1", "scratch", {
      isVideo: false,
      hasAudio: true,
      hasTranscript: false,
      hasNotes: false,
      hasTimeline: false,
      hasFramesManifest: false,
      hasPresentationSegments: false,
      hasPresentationDeck: false,
      hasPresentationAnalysis: false,
    })

    expect(plan.extractAudio.wouldRun).toBe(false)
    expect(plan.social.wouldRun).toBe(false)
    expect(plan.social.clipCount).toBe(0)
  })

  test("from notes only runs missing notes stage", () => {
    const plan = planProcessStages("/meetings/m1", "notes", {
      isVideo: true,
      hasAudio: true,
      hasTranscript: true,
      hasNotes: true,
      hasTimeline: true,
      hasFramesManifest: true,
      hasPresentationSegments: true,
      hasPresentationDeck: true,
      hasPresentationAnalysis: true,
      presentationMode: "deck" as const,
      hasMemoryStore: true,
    })

    expect(plan.extractAudio.wouldRun).toBe(false)
    expect(plan.transcribe.wouldRun).toBe(false)
    expect(plan.social.wouldRun).toBe(false)
    expect(plan.timeline.wouldRun).toBe(false)
    expect(plan.notes.wouldRun).toBe(false)
    expect(plan.memoryIndex.wouldRun).toBe(true)
    expect(plan.presentation.wouldRun).toBe(false)
    expect(plan.presentationVision.wouldRun).toBe(false)
  })

  test("from notes skips presentation when deck artifacts exist", () => {
    const plan = planProcessStages("/meetings/m1", "notes", {
      isVideo: true,
      hasAudio: true,
      hasTranscript: true,
      hasNotes: false,
      hasTimeline: true,
      hasFramesManifest: true,
      hasPresentationSegments: true,
      hasPresentationDeck: true,
      hasPresentationAnalysis: false,
      presentationMode: "deck",
      hasVisionProvider: true,
    })

    expect(plan.presentation.wouldRun).toBe(false)
    expect(plan.presentationVision.wouldRun).toBe(true)
  })
})

describe("estimateClipCount", () => {
  test("returns zero without duration", () => {
    expect(estimateClipCount(undefined)).toBe(0)
    expect(estimateClipCount(0)).toBe(0)
  })

  test("caps estimate at max clips per meeting", () => {
    expect(
      estimateClipCount(600_000, {
        mergeGapMs: 750,
        paddingMs: 500,
        minDurationMs: 3_000,
        maxClipDurationMs: 120_000,
        maxClipsPerMeeting: 5,
      }),
    ).toBe(5)
  })
})

describe("formatProcessDryRunReport", () => {
  test("formats a readable dry-run summary", () => {
    const report = formatProcessDryRunReport("m1", {
      extractAudio: { wouldRun: true },
      transcribe: { wouldRun: false },
      social: { wouldRun: true, clipCount: 3, clipCountSource: "transcript" },
      timeline: { wouldRun: true },
      visualFrames: { wouldRun: true },
      previewFrames: { wouldRun: false },
      frameCuration: { wouldRun: false },
      presentation: { wouldRun: false },
      presentationVision: { wouldRun: false },
      notes: { wouldRun: true },
      memoryIndex: { wouldRun: false },
    })

    expect(report).toContain("Dry run: m1")
    expect(report).toContain("extract_audio: run")
    expect(report).toContain("transcribe: skip")
    expect(report).toContain("social: 3 clips (transcript)")
    expect(report).toContain("memory_index: skip")
  })
})
