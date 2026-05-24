import type { ChatScope } from "../chat-scope"
import type { MeetingScreen } from "./meeting-app-model"
import { MEETING_SCREEN_ORDER, getNextMeetingScreen } from "./meeting-app-model"

export type InteractiveAction =
  | { type: "none" }
  | { type: "quit" }
  | { type: "set_screen"; screen: MeetingScreen }
  | { type: "scroll"; delta: number }
  | { type: "submit_chat"; text: string }
  | { type: "open_meeting"; index: number }

export type InteractiveSessionState = {
  mode: "meetings_list" | "meeting_detail"
  meetingId?: string
  screen: MeetingScreen
  scrollOffset: number
  chatDraft: string
  chatScope: ChatScope
  selectedMeetingIndex: number
  meetingCount: number
}

export function createInitialMeetingSession(
  meetingId: string,
  screen: MeetingScreen = "overview",
): InteractiveSessionState {
  return {
    mode: "meeting_detail",
    meetingId,
    screen,
    scrollOffset: 0,
    chatDraft: "",
    chatScope: "meeting",
    selectedMeetingIndex: 0,
    meetingCount: 0,
  }
}

export function createInitialMeetingsListSession(meetingCount: number): InteractiveSessionState {
  return {
    mode: "meetings_list",
    screen: "overview",
    scrollOffset: 0,
    chatDraft: "",
    chatScope: "meeting",
    selectedMeetingIndex: 0,
    meetingCount,
  }
}

const SCREEN_KEYS: Record<string, MeetingScreen> = {
  m: "overview",
  v: "overview",
  t: "transcript",
  s: "social",
  n: "notes",
  c: "chat",
  "?": "help",
}

export function reduceInteractiveSession(
  state: InteractiveSessionState,
  key: string,
): { state: InteractiveSessionState; action: InteractiveAction } {
  const normalized = key.toLowerCase()

  if (normalized === "q") return { state, action: { type: "quit" } }

  if (state.mode === "meetings_list") {
    return reduceMeetingsListKey(state, normalized)
  }

  const digitResult = trySetScreenFromDigit(state, normalized)
  if (digitResult) return digitResult

  const scrollResult = tryScroll(state, normalized)
  if (scrollResult) return scrollResult

  const shortcutScreen = SCREEN_KEYS[normalized]
  if (shortcutScreen) {
    return {
      state: { ...state, screen: shortcutScreen, scrollOffset: 0 },
      action: { type: "set_screen", screen: shortcutScreen },
    }
  }

  const scopeResult = tryToggleChatScope(state, normalized)
  if (scopeResult) return scopeResult

  const chatResult = tryReduceChatInput(state, key, normalized)
  if (chatResult) return chatResult

  if (normalized === "tab") {
    const next = getNextMeetingScreen(state.screen, 1)
    return {
      state: { ...state, screen: next, scrollOffset: 0 },
      action: { type: "set_screen", screen: next },
    }
  }

  return { state, action: { type: "none" } }
}

function reduceMeetingsListKey(
  state: InteractiveSessionState,
  normalized: string,
): { state: InteractiveSessionState; action: InteractiveAction } {
  if (normalized === "j") {
    const next = Math.min(state.selectedMeetingIndex + 1, Math.max(0, state.meetingCount - 1))
    return { state: { ...state, selectedMeetingIndex: next }, action: { type: "none" } }
  }
  if (normalized === "k") {
    const next = Math.max(state.selectedMeetingIndex - 1, 0)
    return { state: { ...state, selectedMeetingIndex: next }, action: { type: "none" } }
  }
  if (normalized === "enter") {
    return { state, action: { type: "open_meeting", index: state.selectedMeetingIndex } }
  }
  return { state, action: { type: "none" } }
}

function trySetScreenFromDigit(
  state: InteractiveSessionState,
  normalized: string,
): { state: InteractiveSessionState; action: InteractiveAction } | null {
  const digit = Number(normalized)
  if (digit < 1 || digit > MEETING_SCREEN_ORDER.length) return null

  const screen = MEETING_SCREEN_ORDER[digit - 1]
  if (!screen) return null

  return {
    state: { ...state, screen, scrollOffset: 0 },
    action: { type: "set_screen", screen },
  }
}

function tryScroll(
  state: InteractiveSessionState,
  normalized: string,
): { state: InteractiveSessionState; action: InteractiveAction } | null {
  if (normalized === "j") {
    return {
      state: { ...state, scrollOffset: state.scrollOffset + 1 },
      action: { type: "scroll", delta: 1 },
    }
  }
  if (normalized === "k") {
    return {
      state: { ...state, scrollOffset: Math.max(0, state.scrollOffset - 1) },
      action: { type: "scroll", delta: -1 },
    }
  }
  return null
}

function tryToggleChatScope(
  state: InteractiveSessionState,
  normalized: string,
): { state: InteractiveSessionState; action: InteractiveAction } | null {
  if (state.screen !== "chat" || normalized !== "a") return null
  const nextScope = state.chatScope === "meeting" ? "all" : "meeting"
  return {
    state: { ...state, chatScope: nextScope },
    action: { type: "none" },
  }
}

function tryReduceChatInput(
  state: InteractiveSessionState,
  key: string,
  normalized: string,
): { state: InteractiveSessionState; action: InteractiveAction } | null {
  if (state.screen !== "chat") return null

  if (normalized === "enter" && state.chatDraft.trim()) {
    const text = state.chatDraft.trim()
    return {
      state: { ...state, chatDraft: "" },
      action: { type: "submit_chat", text },
    }
  }

  if (normalized === "backspace") {
    return {
      state: { ...state, chatDraft: state.chatDraft.slice(0, -1) },
      action: { type: "none" },
    }
  }

  if (key.length === 1 && !key.startsWith("\u001b")) {
    return {
      state: { ...state, chatDraft: state.chatDraft + key },
      action: { type: "none" },
    }
  }

  return null
}
