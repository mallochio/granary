import { describe, expect, test } from "bun:test"

import { createInitialMeetingSession, createInitialMeetingsListSession } from "./interactive-session"
import { buildRichMeetingDetailView, buildRichMeetingsListView, buildRichTuiViewFromSession } from "./rich-tui-view"

describe("rich-tui-view", () => {
  test("builds meetings list with selection marker", () => {
    const view = buildRichMeetingsListView({
      meetings: [
        { id: "a", title: "Planning", status: "ready" },
        { id: "b", title: "Retro", status: "imported" },
      ],
      selectedIndex: 1,
    })

    expect(view.kind).toBe("meetings_list")
    expect(view.brandTitle).toBe("GRANARY")
    expect(view.content.length).toBeGreaterThan(2)
  })

  test("buildRichTuiViewFromSession maps list state", () => {
    const view = buildRichTuiViewFromSession({
      state: createInitialMeetingsListSession(1),
      meetings: [{ id: "m1", title: "Sync", status: "ready" }],
      chatHistory: [],
    })

    expect(view.kind).toBe("meetings_list")
    expect(view.footer).toContain("Enter")
  })

  test("chat view shows scope line and sources", () => {
    const view = buildRichMeetingDetailView({
      meeting: {
        id: "m1",
        title: "Sync",
        status: "processed",
        sourceMediaPath: "media/x.mp4",
        localPath: "/tmp/m1",
        createdAt: "",
        updatedAt: "",
        speakers: [],
        media: { originalPath: "media/x.mp4", audioPath: "media/audio.wav" },
      },
      artifacts: {
        timeline: { events: [] },
        social: { signals: [] },
        notes: "Notes",
      },
      screen: "chat",
      scrollOffset: 0,
      chatScope: "all",
      chatHistory: [
        {
          role: "assistant",
          content: "Answer",
          sources: [{ meetingTitle: "Planning", snippet: "roadmap delay" }],
        },
      ],
    })

    const serialized = view.content.map((line) => JSON.stringify(line.text)).join("\n")
    expect(serialized).toContain("Scope: All meetings")
    expect(serialized).toContain("Sources:")
    expect(serialized).toContain("Planning")
    expect(view.footer).toContain("a scope")
  })
})
