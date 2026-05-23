import { describe, expect, test } from "bun:test"

import { planSpeakerVideoClips } from "./segment-speaker-video"

describe("planSpeakerVideoClips overlap clamping", () => {
  test("shrinks padding when another speaker turn is adjacent", () => {
    const clips = planSpeakerVideoClips(
      [
        { speakerId: "speaker_a", startMs: 10_000, endMs: 15_000 },
        { speakerId: "speaker_b", startMs: 15_200, endMs: 20_000 },
      ],
      { mergeGapMs: 750, paddingMs: 500, minDurationMs: 0, maxClipDurationMs: 120_000 },
    )

    const clipA = clips.find((clip) => clip.speakerId === "speaker_a")
    expect(clipA?.sourceEndMs).toBeLessThanOrEqual(15_200)
    expect(clipA?.qualityWarnings).toContain("overlapping_speaker")
  })
})
