import { describe, expect, test } from "bun:test"

import type { MeetingTimelineEvent } from "../domain/timeline"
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
          // Timelines written by older versions can still contain social_signal events; they must be ignored.
          { id: "s1", type: "social_signal", signal: "hesitation", startMs: 60000, endMs: 65000 } as unknown as MeetingTimelineEvent,
        ]
      },
      speakers: [{ id: "A", label: "Avery", source: "user" }],
      memory: [{ id: "m1", meetingId: "Last Q", kind: "decision", content: "Budget locked.", metadata: {}, score: 1, source: "keyword" }]
    })

    expect(prompt).toContain("Quarterly Planning")
    expect(prompt).toContain("Avery: Let's increase the budget.")
    expect(prompt).toContain("01:00") // Time formatting
    expect(prompt).not.toContain("hesitation")
    expect(prompt).toContain("Budget locked.")
    expect(prompt).toContain("Summary")
    expect(prompt).toContain("Decisions")
    expect(prompt).toContain("Action Items")
    expect(prompt).toContain("Mistral diarized transcript")
    expect(prompt).not.toContain("Interhuman")
    expect(prompt).not.toContain("Social & Engagement")
    expect(prompt).not.toContain("Visual Frames")
    expect(prompt).not.toContain("Presentation & Slides")
    expect(prompt).toContain("chief-of-staff style")
    expect(prompt).toContain("do not infer real names")
  })
})
