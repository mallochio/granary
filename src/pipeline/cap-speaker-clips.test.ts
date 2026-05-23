import { describe, expect, test } from "bun:test"

import { capSpeakerClips } from "./cap-speaker-clips"

describe("capSpeakerClips", () => {
  test("keeps longest clips when over max", () => {
    const clips = [
      { id: "a", durationMs: 3000 },
      { id: "b", durationMs: 9000 },
      { id: "c", durationMs: 5000 },
    ] as Array<{ id: string; durationMs: number }>

    const capped = capSpeakerClips(clips as never, 2)
    expect(capped.map((clip) => clip.id)).toEqual(["b", "c"])
  })
})
