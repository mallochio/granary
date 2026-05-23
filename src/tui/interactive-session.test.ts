import { describe, expect, test } from "bun:test"

import {
  type InteractiveSessionState,
  createInitialMeetingSession,
  createInitialMeetingsListSession,
  reduceInteractiveSession,
} from "./interactive-session"

describe("interactive session", () => {
  test("j/k scroll transcript lines", () => {
    const state = createInitialMeetingSession("m1", "transcript")
    const down = reduceInteractiveSession(state, "j")
    expect(down.state.scrollOffset).toBe(1)
    const up = reduceInteractiveSession(down.state, "k")
    expect(up.state.scrollOffset).toBe(0)
  })

  test("screen shortcuts switch active screen", () => {
    let state = createInitialMeetingSession("m1", "overview")
    state = reduceInteractiveSession(state, "t").state
    expect(state.screen).toBe("transcript")
    state = reduceInteractiveSession(state, "c").state
    expect(state.screen).toBe("chat")
  })

  test("number keys jump to tab screens", () => {
    let state = createInitialMeetingSession("m1", "overview")
    state = reduceInteractiveSession(state, "3").state
    expect(state.screen).toBe("social")
    state = reduceInteractiveSession(state, "5").state
    expect(state.screen).toBe("chat")
  })

  test("a on chat screen toggles chatScope", () => {
    let state = createInitialMeetingSession("m1", "chat")
    expect(state.chatScope).toBe("meeting")
    state = reduceInteractiveSession(state, "a").state
    expect(state.chatScope).toBe("all")
    state = reduceInteractiveSession(state, "a").state
    expect(state.chatScope).toBe("meeting")
  })

  test("enter in chat mode submits draft", () => {
    const state: InteractiveSessionState = {
      ...createInitialMeetingSession("m1", "chat"),
      chatDraft: "What was decided?",
    }
    const result = reduceInteractiveSession(state, "enter")
    expect(result.action).toEqual({ type: "submit_chat", text: "What was decided?" })
    expect(result.state.chatDraft).toBe("")
  })

  test("meetings list j/k selects meeting", () => {
    let state = createInitialMeetingsListSession(3)
    state = reduceInteractiveSession(state, "j").state
    expect(state.selectedMeetingIndex).toBe(1)
    const open = reduceInteractiveSession(state, "enter")
    expect(open.action).toEqual({ type: "open_meeting", index: 1 })
  })

  test("q quits", () => {
    const result = reduceInteractiveSession(createInitialMeetingSession("m1"), "q")
    expect(result.action).toEqual({ type: "quit" })
  })
})
