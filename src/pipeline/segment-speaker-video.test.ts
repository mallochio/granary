import { describe, expect, test } from "bun:test"

import { planSpeakerVideoClips } from "./segment-speaker-video"

describe("planSpeakerVideoClips", () => {
  test("merges adjacent turns from the same speaker when the gap is within the threshold", () => {
    const clips = planSpeakerVideoClips(
      [
        { speakerId: "speaker_a", startMs: 10_000, endMs: 15_000 },
        { speakerId: "speaker_a", startMs: 15_500, endMs: 20_000 },
      ],
      { mergeGapMs: 750, paddingMs: 0, minDurationMs: 0, maxClipDurationMs: 120_000 },
    )

    expect(clips).toEqual([
      {
        id: "speaker_a_000010000_000020000",
        speakerId: "speaker_a",
        sourceStartMs: 10_000,
        sourceEndMs: 20_000,
        durationMs: 10_000,
        wordCount: 0,
        segmentCount: 2,
        reason: "merged_speaker_turns",
        containsSingleExpectedSpeaker: true,
        qualityWarnings: [],
      },
    ])
  })

  test("keeps different speakers in separate clips", () => {
    const clips = planSpeakerVideoClips(
      [
        { speakerId: "speaker_a", startMs: 10_000, endMs: 15_000 },
        { speakerId: "speaker_b", startMs: 15_500, endMs: 20_000 },
      ],
      { mergeGapMs: 750, paddingMs: 0, minDurationMs: 0, maxClipDurationMs: 120_000 },
    )

    expect(clips.map((clip) => clip.speakerId)).toEqual(["speaker_a", "speaker_b"])
  })

  test("filters out clips shorter than the minimum duration", () => {
    const clips = planSpeakerVideoClips(
      [{ speakerId: "speaker_a", startMs: 10_000, endMs: 11_000 }],
      { mergeGapMs: 750, paddingMs: 0, minDurationMs: 3_000, maxClipDurationMs: 120_000 },
    )

    expect(clips).toEqual([])
  })

  test("attaches transcript informativeness metadata to clip plans", () => {
    const clips = planSpeakerVideoClips(
      [
        { speakerId: "speaker_a", startMs: 0, endMs: 5_000, text: "Hello there" },
        { speakerId: "speaker_a", startMs: 5_000, endMs: 10_000, text: "General Kenobi" },
      ],
      { mergeGapMs: 750, paddingMs: 0, minDurationMs: 0, maxClipDurationMs: 120_000 },
    )

    expect(clips[0]).toMatchObject({
      wordCount: "Hello there".length + "General Kenobi".length,
      segmentCount: 2,
    })
  })

  test("caps by transcript informativeness instead of duration alone", () => {
    const clips = planSpeakerVideoClips(
      [
        { speakerId: "speaker_a", startMs: 0, endMs: 60_000, text: "A".repeat(200) },
        { speakerId: "speaker_b", startMs: 60_000, endMs: 65_000, text: "B".repeat(50) },
        { speakerId: "speaker_c", startMs: 65_000, endMs: 120_000, text: "C".repeat(20) },
      ],
      {
        mergeGapMs: 750,
        paddingMs: 0,
        minDurationMs: 0,
        maxClipDurationMs: 120_000,
        maxClipsPerMeeting: 2,
      },
    )

    expect(clips.map((clip) => clip.speakerId)).toEqual(["speaker_a", "speaker_b"])
  })
})
