import { describe, expect, test } from "bun:test"

import type { MeetingIndex } from "../storage/file-meeting-store"
import { createMeetingStatusTuiModel } from "./meeting-status-tui-model"

describe("createMeetingStatusTuiModel", () => {
  test("renders imported meeting state", () => {
    const meeting: MeetingIndex = {
      id: "m1",
      title: "Planning",
      status: "imported",
      sourceMediaPath: "/tmp/planning.mp4",
      localPath: "/tmp/m1",
      createdAt: "2026-05-16",
      updatedAt: "2026-05-16",
      speakers: []
    }

    const model = createMeetingStatusTuiModel({ meeting })

    expect(model.title).toBe("Planning")
    expect(model.panes[0]).toEqual({
      title: "Status",
      lines: ["status: imported", "Run: granary process m1 --demo"]
    })
  })
})
