import { describe, expect, test } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"

import { runOpenTuiInteractive } from "./opentui-interactive"
import { buildRichTuiViewFromSession } from "./rich-tui-view"

async function testRenderer(opts: Parameters<typeof createTestRenderer>[0]) {
  const env = await createTestRenderer({ ...opts, testing: true })
  return env.renderer
}

const meeting = {
  id: "m1",
  title: "Planning",
  status: "processed",
  localPath: "/tmp/m1",
  createdAt: "now",
  updatedAt: "now",
  speakers: [],
}

describe("runOpenTuiInteractive integration", () => {
  test("renders meeting detail and quits with q", async () => {
    const meetings = [meeting]

    const code = await runOpenTuiInteractive({
      initialMeetingId: "m1",
      initialScreen: "overview",
      listMeetings: async () => meetings,
      render: async (state, chatHistory) =>
        buildRichTuiViewFromSession({ state, meetings, meeting, chatHistory }),
      createRenderer: testRenderer,
      onTestDrive: async (drive) => {
        expect(drive.getState().mode).toBe("meeting_detail")
        expect(drive.getState().meetingId).toBe("m1")
        await drive.pressSessionKey("q")
      },
    })

    expect(code).toBe(0)
  })
})
