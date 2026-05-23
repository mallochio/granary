import { describe, expect, test } from "bun:test"

import { createMeetingAppModel, getNextMeetingScreen } from "./meeting-app-model"

describe("meeting app model", () => {
  test("rotates screens and renders social pane", () => {
    expect(getNextMeetingScreen("overview", 1)).toBe("transcript")
    const model = createMeetingAppModel({
      meeting: { id: "m1", title: "Sync", status: "processed", sourceMediaPath: "x", localPath: "x", createdAt: "now", updatedAt: "now", speakers: [], media: { kind: "video", originalPath: "media/original.mp4" } },
      activeScreen: "social",
      artifacts: {
        timeline: {
          meetingId: "m1",
          events: [
            { id: "t1", type: "transcript", startMs: 0, endMs: 1000, speakerId: "speaker_a", text: "Hi" },
            { id: "s1", type: "social_signal", startMs: 0, endMs: 1000, speakerId: "speaker_a", signal: "hesitation" },
          ],
        },
        social: { signals: [] },
        notes: "# Summary\nDone",
      },
    })
    expect(model.panes.some((pane) => pane.title === "Social Signals")).toBe(true)
  })
})
