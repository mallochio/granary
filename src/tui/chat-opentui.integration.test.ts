import { describe, expect, test } from "bun:test"
import { createTestRenderer } from "@opentui/core/testing"

import { runChatOpenTui } from "./chat-opentui"

async function testRenderer(opts: Parameters<typeof createTestRenderer>[0]) {
  const env = await createTestRenderer({ ...opts, testing: true })
  return env.renderer
}

describe("runChatOpenTui integration", () => {
  test("submits a query and records assistant reply", async () => {
    let submitted: { text: string; scope: string } | undefined

    const code = await runChatOpenTui({
      granaryHome: "/tmp/granary-chat-test",
      initialScope: "all",
      listMeetings: async () => [{ id: "m1", title: "Planning" }],
      onSubmit: async (input) => {
        submitted = { text: input.text, scope: input.scope }
        return { role: "assistant", content: "Roadmap delayed two weeks." }
      },
      createRenderer: testRenderer,
      onTestDrive: async (drive) => {
        await drive.submitText("What changed on the roadmap?")
        expect(submitted?.scope).toBe("all")
        expect(submitted?.text).toBe("What changed on the roadmap?")
        const history = drive.getHistory()
        expect(history.some((line) => line.content.includes("Roadmap delayed"))).toBe(true)
        drive.destroy()
      },
    })

    expect(code).toBe(0)
  })

  test("toggle scope with a and quit with q", async () => {
    const code = await runChatOpenTui({
      granaryHome: "/tmp/granary-chat-test",
      meetingId: "m1",
      initialScope: "meeting",
      listMeetings: async () => [{ id: "m1", title: "Planning" }],
      onSubmit: async () => ({ role: "assistant", content: "ok" }),
      createRenderer: testRenderer,
      onTestDrive: async (drive) => {
        expect(drive.getScope()).toBe("meeting")
        await drive.submitText("a")
        expect(drive.getScope()).toBe("all")
        await drive.submitText("q")
      },
    })

    expect(code).toBe(0)
  })
})
