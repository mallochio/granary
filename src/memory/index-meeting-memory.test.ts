import { describe, expect, test } from "bun:test"

import { extractMemoryDocuments } from "./index-meeting-memory"

describe("extractMemoryDocuments", () => {
  test("extracts documents from transcript and notes", () => {
    const documents = extractMemoryDocuments({
      meetingId: "m1",
      meetingTitle: "Planning",
      transcript: {
        speakers: [{ id: "A", label: "Speaker A", source: "test" }],
        segments: [
          { id: "t1", speakerId: "A", startMs: 0, endMs: 1000, text: "Let's fix onboarding." }
        ]
      },
      notes: "# Summary\nIt was a good meeting.\n# Action Items\n- Fix onboarding"
    })

    const withSocial = extractMemoryDocuments({
      meetingId: "m1",
      meetingTitle: "Planning",
      transcript: {
        speakers: [{ id: "A", label: "Speaker A", source: "test" }],
        segments: [{ id: "t1", speakerId: "A", startMs: 0, endMs: 1000, text: "Hello" }],
      },
      socialSignals: [{
        id: "s1",
        signal: "hesitation",
        startMs: 0,
        endMs: 1000,
        speakerId: "A",
        probability: "high",
      }],
    })
    expect(withSocial.some((doc) => doc.kind === "social_signal")).toBe(true)

    expect(documents.length).toBeGreaterThanOrEqual(2)
    expect(documents.some((doc) => doc.kind === "note_section")).toBe(true)

    expect(documents[0]).toEqual({
      id: "m1-t1",
      meetingId: "m1",
      kind: "transcript_segment",
      speakerId: "A",
      startMs: 0,
      endMs: 1000,
      content: "Let's fix onboarding.",
      metadata: { meetingTitle: "Planning" }
    })

    expect(documents[1]).toEqual({
      id: "m1-notes",
      meetingId: "m1",
      kind: "meeting_summary",
      content: "# Summary\nIt was a good meeting.\n# Action Items\n- Fix onboarding",
      metadata: { meetingTitle: "Planning" }
    })
  })
})
