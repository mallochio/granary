import { describe, expect, test } from "bun:test"

import { buildProductionNotesPrompt } from "./generate-notes"

describe("buildProductionNotesPrompt", () => {
  test("generates structured prompt with citations and sections", () => {
    const prompt = buildProductionNotesPrompt({
      meetingId: "m1",
      title: "Quarterly Planning",
      timeline: {
        meetingId: "m1",
        events: [
          { id: "t1", type: "transcript", speakerId: "A", startMs: 60000, endMs: 65000, text: "Let's increase the budget." },
          { id: "s1", type: "social_signal", signal: "hesitation", startMs: 60000, endMs: 65000, probability: "high" }
        ]
      },
      speakers: [{ id: "A", label: "Avery", source: "user" }],
      memory: [{ id: "m1", meetingId: "Last Q", kind: "decision", content: "Budget locked.", metadata: {}, score: 1, source: "keyword" }]
    })

    expect(prompt).toContain("Quarterly Planning")
    expect(prompt).toContain("Avery: Let's increase the budget.")
    expect(prompt).toContain("01:00") // Time formatting
    expect(prompt).toContain("hesitation")
    expect(prompt).toContain("Budget locked.")
    expect(prompt).toContain("Summary")
    expect(prompt).toContain("Decisions")
    expect(prompt).toContain("Action Items")
    expect(prompt).toContain("cautious language")
    expect(prompt).toContain("Mistral diarized transcript")
    expect(prompt).toContain("Interhuman video/social analysis")
    expect(prompt).toContain("chief-of-staff style")
    expect(prompt).toContain("do not infer real names")
  })
})
