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
          { id: "sig1", type: "social_signal", speakerId: "Speaker A", startMs: 1000, endMs: 2000, signal: "engaged" },
          { id: "note1", type: "note", startMs: 0, section: "action_item", text: "Follow up", citationIds: [] }
        ]
      },
      social: { signals: [] },
      notes: "# Notes\nSome notes here."
    }

    const model = createProcessedMeetingTuiModel({ meeting, artifacts })

    expect(model.title).toBe("Planning")
    expect(model.panes[0].title).toBe("Overview")
    expect(model.panes[0].lines[0]).toBe("ID: m1")
    expect(model.panes[0].lines[1]).toBe("Status: processed")
    expect(model.panes[0].lines[2]).toContain("2026")
    expect(model.panes[0].lines[3]).toBe("Source: /tmp/planning.mp4")
    
    expect(model.panes[1]).toEqual({
      title: "Notes",
      lines: ["# Notes", "Some notes here."]
    })
    expect(model.panes[2]).toEqual({
      title: "Action Items",
      lines: ["Follow up"]
    })
    expect(model.panes[3]).toEqual({
      title: "Transcript",
      lines: ["00:01 Speaker A Hello [engaged]"]
    })
  })
})
