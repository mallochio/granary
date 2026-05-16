import { describe, expect, test } from "bun:test"

import { createProcessedMeetingTuiModel } from "./processed-meeting-tui-model"
import type { MeetingIndex, MeetingArtifacts } from "../storage/file-meeting-store"

describe("createProcessedMeetingTuiModel", () => {
  test("renders transcript rows with social badges and notes", () => {
    const meeting: MeetingIndex = {
      id: "m1",
      title: "Planning",
      status: "processed",
      sourceMediaPath: "/tmp/planning.mp4",
      localPath: "/tmp/m1",
      createdAt: "2026-05-16",
      updatedAt: "2026-05-16",
      speakers: []
    }

    const artifacts: MeetingArtifacts = {
      timeline: {
        meetingId: "m1",
        events: [
          { id: "t1", type: "transcript", speakerId: "Speaker A", startMs: 1000, endMs: 2000, text: "Hello" },
          { id: "sig1", type: "social_signal", speakerId: "Speaker A", startMs: 1000, endMs: 2000, signal: "engaged" }
        ]
      },
      social: { signals: [] },
      notes: "# Notes\nSome notes here."
    }

    const model = createProcessedMeetingTuiModel({ meeting, artifacts })

    expect(model.title).toBe("Planning")
    expect(model.panes[0]).toEqual({
      title: "Transcript",
      lines: ["00:01 Speaker A Hello [engaged]"]
    })
    expect(model.panes[1]).toEqual({
      title: "Notes",
      lines: ["# Notes", "Some notes here."]
    })
  })
})
