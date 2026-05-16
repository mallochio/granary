import { describe, expect, test } from "bun:test"

import { createMeetingDetailModel } from "./meeting-detail-model"

describe("meeting detail model states", () => {
  test("handles failed meeting with error metadata", () => {
    const model = createMeetingDetailModel({
      meeting: {
        id: "m1",
        title: "Planning",
        status: "failed",
        durationMs: 60000,
        speakers: [{ id: "speaker_a", label: "Alice", source: "diarization" }],
        lastError: { message: "transcription failed", stage: "transcribing" },
      },
      transcript: { segments: [] },
    })

    expect(model.status).toBe("failed")
    expect(model.error).toBeDefined()
    expect(model.error?.message).toBe("transcription failed")
    expect(model.error?.stage).toBe("transcribing")
  })

  test("handles processing meeting without artifacts", () => {
    const model = createMeetingDetailModel({
      meeting: {
        id: "m1",
        title: "Planning",
        status: "processing",
        durationMs: 60000,
        speakers: [],
      },
      transcript: null,
      socialSignals: null,
      notes: null,
    })

    expect(model.status).toBe("processing")
    expect(model.transcriptRows).toEqual([])
    expect(model.notes).toBeUndefined()
  })

  test("handles imported meeting without processing", () => {
    const model = createMeetingDetailModel({
      meeting: {
        id: "m1",
        title: "Planning",
        status: "imported",
        durationMs: 60000,
        speakers: [],
      },
      transcript: null,
      socialSignals: null,
      notes: null,
    })

    expect(model.status).toBe("imported")
    expect(model.transcriptRows).toEqual([])
    expect(model.notes).toBeUndefined()
  })
})
