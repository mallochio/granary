import { describe, expect, test } from "bun:test"

import { createInitialMeetingsListSession } from "./interactive-session"
import { applyInteractiveAction, keyEventToSessionKey } from "./opentui-interactive"

describe("keyEventToSessionKey", () => {
  test("maps navigation and letter keys", () => {
    expect(keyEventToSessionKey({ name: "return", sequence: "\r", ctrl: false, meta: false } as never)).toBe("enter")
    expect(keyEventToSessionKey({ name: "j", sequence: "j", ctrl: false, meta: false } as never)).toBe("j")
    expect(keyEventToSessionKey({ name: "up", sequence: "\u001b[A", ctrl: false, meta: false } as never)).toBe("k")
    expect(keyEventToSessionKey({ name: "c", sequence: "c", ctrl: true, meta: false } as never)).toBeNull()
  })
})

describe("applyInteractiveAction", () => {
  test("opens meeting by list index", async () => {
    const state = await applyInteractiveAction(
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
})
