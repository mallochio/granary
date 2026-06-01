import { describe, expect, test } from "bun:test"

import {
  capSpeakerClips,
  countClipSegmentContent,
  scoreClipInformativeness,
  type SegmentForScoring,
} from "./cap-speaker-clips"
import type { SpeakerVideoClipPlan } from "./segment-speaker-video"

function makeClip(overrides: Partial<SpeakerVideoClipPlan> & Pick<SpeakerVideoClipPlan, "id">): SpeakerVideoClipPlan {
  return {
    speakerId: "speaker_a",
    sourceStartMs: 0,
    sourceEndMs: 10_000,
    durationMs: 10_000,
    wordCount: 0,
    segmentCount: 0,
    reason: "speaker_turn",
    containsSingleExpectedSpeaker: true,
    qualityWarnings: [],
    ...overrides,
  }
}

describe("countClipSegmentContent", () => {
  test("counts overlapping segment text and segment count for the clip speaker", () => {
    const segments: SegmentForScoring[] = [
      { speakerId: "speaker_a", startMs: 0, endMs: 5_000, text: "Hello world" },
      { speakerId: "speaker_a", startMs: 5_000, endMs: 10_000, text: "Again" },
      { speakerId: "speaker_b", startMs: 0, endMs: 10_000, text: "Other speaker" },
      { speakerId: "speaker_a", startMs: 12_000, endMs: 15_000, text: "Outside window" },
    ]

    expect(
      countClipSegmentContent(
        { speakerId: "speaker_a", sourceStartMs: 0, sourceEndMs: 10_000 },
        segments,
      ),
    ).toEqual({ wordCount: "Hello world".length + "Again".length, segmentCount: 2 })
  })
})

describe("scoreClipInformativeness", () => {
  test("uses clip metadata when segments are not provided", () => {
    const clip = makeClip({ id: "a", wordCount: 42, segmentCount: 3, durationMs: 5_000 })

    expect(scoreClipInformativeness(clip)).toEqual({ wordCount: 42, segmentCount: 3 })
  })

  test("recomputes from segments when provided", () => {
    const clip = makeClip({ id: "a", wordCount: 1, segmentCount: 1, sourceStartMs: 0, sourceEndMs: 5_000 })
    const segments: SegmentForScoring[] = [
      { speakerId: "speaker_a", startMs: 0, endMs: 5_000, text: "Fresh transcript" },
    ]

    expect(scoreClipInformativeness(clip, segments)).toEqual({
      wordCount: "Fresh transcript".length,
      segmentCount: 1,
    })
  })
})

describe("capSpeakerClips", () => {
  test("returns all clips when under max", () => {
    const clips = [makeClip({ id: "a" }), makeClip({ id: "b" })]

    expect(capSpeakerClips(clips, 3)).toEqual(clips)
  })

  test("prefers clips with more transcript text over longer silent clips", () => {
    const clips = [
      makeClip({ id: "silent-long", durationMs: 20_000, wordCount: 0, segmentCount: 0 }),
      makeClip({ id: "talkative-short", durationMs: 5_000, wordCount: 120, segmentCount: 4 }),
      makeClip({ id: "medium", durationMs: 10_000, wordCount: 40, segmentCount: 2 }),
    ]

    const capped = capSpeakerClips(clips, 2)
    expect(capped.map((clip) => clip.id)).toEqual(["talkative-short", "medium"])
  })

  test("uses segment count as tiebreaker when word counts match", () => {
    const clips = [
      makeClip({ id: "few-segments", durationMs: 20_000, wordCount: 50, segmentCount: 1 }),
      makeClip({ id: "many-segments", durationMs: 5_000, wordCount: 50, segmentCount: 5 }),
    ]

    const capped = capSpeakerClips(clips, 1)
    expect(capped.map((clip) => clip.id)).toEqual(["many-segments"])
  })

  test("uses duration as final tiebreaker", () => {
    const clips = [
      makeClip({ id: "shorter", durationMs: 5_000, wordCount: 10, segmentCount: 1 }),
      makeClip({ id: "longer", durationMs: 12_000, wordCount: 10, segmentCount: 1 }),
    ]

    const capped = capSpeakerClips(clips, 1)
    expect(capped.map((clip) => clip.id)).toEqual(["longer"])
  })

  test("scores from segments when provided", () => {
    const clips = [
      makeClip({
        id: "long-quiet",
        sourceStartMs: 10_000,
        sourceEndMs: 30_000,
        durationMs: 20_000,
        wordCount: 0,
        segmentCount: 0,
      }),
      makeClip({
        id: "short-dense",
        sourceStartMs: 0,
        sourceEndMs: 5_000,
        durationMs: 5_000,
        wordCount: 0,
        segmentCount: 0,
      }),
    ]
    const segments: SegmentForScoring[] = [
      { speakerId: "speaker_a", startMs: 0, endMs: 5_000, text: "Dense transcript content here" },
    ]

    const capped = capSpeakerClips(clips, 1, segments)
    expect(capped.map((clip) => clip.id)).toEqual(["short-dense"])
  })

  test("falls back to duration when no transcript metadata is available", () => {
    const clips = [
      makeClip({ id: "a", durationMs: 3_000 }),
      makeClip({ id: "b", durationMs: 9_000 }),
      makeClip({ id: "c", durationMs: 5_000 }),
    ]

    const capped = capSpeakerClips(clips, 2)
    expect(capped.map((clip) => clip.id)).toEqual(["b", "c"])
  })
})
