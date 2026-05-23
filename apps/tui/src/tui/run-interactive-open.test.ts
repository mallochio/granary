import { describe, expect, test } from "bun:test"

import { runInteractiveOpen } from "./run-interactive-open"

describe("runInteractiveOpen", () => {
  test("submits chat through handler and records history", async () => {
    const writes: string[] = []
    const chatCalls: string[] = []

    const exitCode = await runInteractiveOpen({
      keys: ["c", "h", "i", "enter", "q"],
      stdout: { write: (text) => { writes.push(text) } },
      initialState: {
        mode: "meeting_detail",
        meetingId: "m1",
        screen: "chat",
        scrollOffset: 0,
        chatDraft: "",
        selectedMeetingIndex: 0,
        meetingCount: 0,
      },
      render: async () => ({ title: "T", panes: [] }),
      onChatSubmit: async (text) => {
        chatCalls.push(text)
        return { role: "assistant" as const, content: "Answer" }
      },
    })

    expect(exitCode).toBe(0)
    expect(chatCalls).toEqual(["hi"])
  })
})
