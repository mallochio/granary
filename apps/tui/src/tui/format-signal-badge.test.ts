import { describe, expect, test } from "bun:test"

import { formatSignalBadge, formatTranscriptLineWithSignals } from "./format-signal-badge"

describe("format signal badge", () => {
  test("includes probability and caveat", () => {
    expect(formatSignalBadge({
      signal: "hesitation",
      probability: "high",
      attribution: { type: "single_speaker_clip", confidence: 0.9, caveat: "active speaker may differ" },
    })).toBe("hesitation (high) [!]")
  })

  test("formats transcript line with linked signals", () => {
    const line = formatTranscriptLineWithSignals({
      startMs: 65_000,
      speakerId: "speaker_a",
      text: "Maybe we delay?",
      linkedSignalIds: ["s1"],
      signalsById: new Map([
        ["s1", { id: "s1", signal: "hesitation", probability: "medium" as const }],
      ]),
    })
    expect(line).toContain("[01:05]")
    expect(line).toContain("[hesitation (medium)]")
  })
})
