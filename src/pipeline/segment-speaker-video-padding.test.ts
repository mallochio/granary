import { describe, expect, test } from "bun:test"

import { planSpeakerVideoClips } from "./segment-speaker-video"

describe("planSpeakerVideoClips padding", () => {
  test("adds padding but clamps to zero", () => {
    const clips = planSpeakerVideoClips(
      [{ speakerId: "speaker_a", startMs: 200, endMs: 4000 }],
      { mergeGapMs: 750, paddingMs: 500, minDurationMs: 0, maxClipDurationMs: 120_000 },
    )

    expect(clips[0].sourceStartMs).toBe(0)
    expect(clips[0].sourceEndMs).toBe(4500)
  })
})
