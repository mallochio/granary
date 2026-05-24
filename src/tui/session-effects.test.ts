import { describe, expect, test } from "bun:test"

import { createInitialMeetingsListSession } from "./interactive-session"
import { executeSessionEffects } from "./session-effects"

describe("executeSessionEffects", () => {
  test("opens meeting by list index", async () => {
    const state = await executeSessionEffects(
      { type: "open_meeting", index: 1 },
      {
        state: createInitialMeetingsListSession(2),
        listMeetings: async () => [
          { id: "a", title: "A", status: "ready" },
          { id: "b", title: "B", status: "ready" },
        ],
        chatHistory: [],
      },
    )

    expect(state.mode).toBe("meeting_detail")
    expect(state.meetingId).toBe("b")
  })

  test("appends chat messages on submit_chat", async () => {
    const chatHistory: Array<{ role: string; content: string }> = []
    await executeSessionEffects(
      { type: "submit_chat", text: "What was decided?" },
      {
        state: createInitialMeetingsListSession(0),
        chatHistory,
        onChatSubmit: async () => ({ role: "assistant", content: "Ship v0.2" }),
      },
    )

    expect(chatHistory).toEqual([
      { role: "user", content: "What was decided?" },
      { role: "assistant", content: "Ship v0.2" },
    ])
  })

  test("returns state unchanged for noop actions", async () => {
    const initial = createInitialMeetingsListSession(1)
    const state = await executeSessionEffects(
      { type: "none" },
      { state: initial, chatHistory: [] },
    )
    expect(state).toEqual(initial)
  })
})
