import { describe, expect, test } from "bun:test"

import { renderMeetingText } from "./render-meeting"

describe("renderMeetingText", () => {
  test("renders transcript rows with social signal badges", () => {
    const text = renderMeetingText({
      title: "Planning",
      events: [
        { id: "t1", type: "transcript", speakerId: "speaker_a", startMs: 12_000, endMs: 15_000, text: "I'm not sure." },
        { id: "s1", type: "social_signal", speakerId: "speaker_a", startMs: 12_000, endMs: 14_000, signal: "hesitation" },
      ]
    })

    expect(text).toContain("Planning")
    expect(text).toContain("00:12 speaker_a I'm not sure. [hesitation]")
  })
})
