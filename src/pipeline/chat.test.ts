import { describe, expect, test } from "bun:test"

import { buildChatPrompt } from "./chat"

describe("buildChatPrompt", () => {
  test("includes relevant transcript and social signal context with citation instruction", () => {
    const prompt = buildChatPrompt({
      question: "Where was Bob uncertain?",
      transcriptRows: [{ speakerId: "Bob", startMs: 12000, text: "I am not sure", signalIds: ["s1"] }],
      socialSignals: [{ id: "s1", signal: "hesitation" }],
    })

    expect(prompt).toContain("00:12 Bob: I am not sure [hesitation]")
    expect(prompt).toContain("cite timestamps")
  })
})
