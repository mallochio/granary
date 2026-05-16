import { describe, expect, test } from "bun:test"

import { renderMeetingText } from "./render-meeting"

describe("renderMeetingText", () => {
  test("renders transcript rows with social signal badges", () => {
    const text = renderMeetingText({
      title: "Planning",
      transcriptRows: [
        { speakerId: "speaker_a", startMs: 12_000, text: "I'm not sure.", signalIds: ["s1"] },
      ],
      socialSignals: [{ id: "s1", signal: "hesitation" }],
    })

    expect(text).toContain("Planning")
    expect(text).toContain("00:12 speaker_a I'm not sure. [hesitation]")
  })
})
