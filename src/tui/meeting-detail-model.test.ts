import { describe, expect, test } from "bun:test"

import { createMeetingDetailModel } from "./meeting-detail-model"

describe("meeting detail model", () => {
  test("creates model from processed meeting artifacts", () => {
    const model = createMeetingDetailModel({
      meeting: {
        id: "m1",
        title: "Planning",
        status: "processed",
        durationMs: 180000,
        speakers: [
          { id: "speaker_a", label: "Alice", source: "diarization" },
          { id: "speaker_b", label: "Bob", source: "diarization" },
        ],
      },
      transcript: {
        segments: [
          { id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Hello Bob" },
          { id: "t2", speakerId: "speaker_b", startMs: 3500, endMs: 5000, text: "Hi Alice" },
        ],
      },
      socialSignals: [
        { id: "s1", signal: "engagement", startMs: 1000, endMs: 3000, probability: "high" },
      ],
      notes: "# Summary\n- Discussed launch window",
    })

    expect(model.title).toBe("Planning")
    expect(model.status).toBe("processed")
    expect(model.duration).toBe("03:00")
    expect(model.speakers).toEqual(["Alice", "Bob"])
    expect(model.transcriptRows.length).toBe(2)
    expect(model.transcriptRows[0].speaker).toBe("Alice")
    expect(model.transcriptRows[0].text).toBe("Hello Bob")
    expect(model.transcriptRows[0].badges).toEqual(["engagement"])
    expect(model.notes).toContain("Discussed launch window")
  })
})
