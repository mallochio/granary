import { createCliRenderer } from "@opentui/core"
import type { KeyEvent } from "@opentui/core/lib/KeyHandler.js"

import type { ChatScope } from "../chat-scope"
import { GranaryTheme } from "./granary-tui-theme"
import {
  type InteractiveSessionState,
  createInitialMeetingSession,
  createInitialMeetingsListSession,
  reduceInteractiveSession,
} from "./interactive-session"
import type { ChatMessageLine, MeetingScreen } from "./meeting-app-model"
import { parseChatSubmit } from "./parse-chat-submit"
import { RichTuiShell } from "./rich-opentui-shell"
import type { RichTuiView } from "./rich-tui-view"
import { executeSessionEffects } from "./session-effects"

export type OpenTuiInteractiveTestDrive = {
  pressSessionKey: (key: string) => Promise<void>
  getState: () => InteractiveSessionState
  getChatHistory: () => readonly ChatMessageLine[]
  destroy: () => void
}

export type OpenTuiInteractiveDeps = {
  listMeetings: () => Promise<Array<{ id: string; title: string; status: string }>>
  render: (state: InteractiveSessionState, chatHistory: ChatMessageLine[]) => Promise<RichTuiView>
  onChatSubmit?: (input: {
    meetingId: string
    text: string
    scope: ChatScope
  }) => Promise<ChatMessageLine>
  initialMeetingId?: string
  initialScreen?: MeetingScreen
  testing?: boolean
  createRenderer?: typeof createCliRenderer
  onTestDrive?: (drive: OpenTuiInteractiveTestDrive) => Promise<void>
}

export function keyEventToSessionKey(event: KeyEvent): string | null {
  if (event.name === "return") return "enter"
  if (event.name === "backspace") return "backspace"
  if (event.name === "up") return "k"
  if (event.name === "down") return "j"
  if (event.name === "left" || event.name === "right") return null
  if (event.ctrl || event.meta) return null
  if (event.name.length === 1) return event.name
  if (event.sequence.length === 1) return event.sequence
  return null
}

export function sessionKeyToKeyEvent(key: string): KeyEvent {
  if (key === "enter") return { name: "return", sequence: "\r", ctrl: false, meta: false } as KeyEvent
  if (key === "k") return { name: "up", sequence: "\u001b[A", ctrl: false, meta: false } as KeyEvent
  if (key === "j") return { name: "down", sequence: "\u001b[B", ctrl: false, meta: false } as KeyEvent
  if (key === "tab") return { name: "tab", sequence: "\t", ctrl: false, meta: false } as KeyEvent
  return { name: key, sequence: key, ctrl: false, meta: false } as KeyEvent
}

const GLOBAL_SHORTCUTS = new Set([
  "q",
  "b",
  "j",
  "k",
  "tab",
  "t",
  "n",
  "s",
  "c",
  "v",
  "m",
  "?",
  "a",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
])

export async function runOpenTuiInteractive(deps: OpenTuiInteractiveDeps): Promise<number> {
  const meetings = await deps.listMeetings()
  let state = deps.initialMeetingId
    ? createInitialMeetingSession(deps.initialMeetingId, deps.initialScreen ?? "overview")
    : createInitialMeetingsListSession(meetings.length)
  const chatHistory: ChatMessageLine[] = []
  let chatPending = false

  let resolveClose: () => void
  const closePromise = new Promise<void>((resolve) => {
    resolveClose = resolve
  })

  const createRenderer = deps.createRenderer ?? createCliRenderer
  const renderer = await createRenderer({
    exitOnCtrlC: true,
    enableMouseMovement: !deps.onTestDrive,
    useMouse: !deps.onTestDrive,
    autoFocus: true,
    backgroundColor: GranaryTheme.bg,
    testing: deps.testing ?? Boolean(deps.onTestDrive),
    onDestroy() {
      resolveClose?.()
    },
  })

  const refresh = async (shell: RichTuiShell) => {
    const view = await deps.render(state, chatHistory)
    shell.update(
      { ...view, thinking: chatPending || view.thinking },
      { focusChat: state.mode === "meeting_detail" && state.screen === "chat" && !chatPending },
    )
  }

  const shell = new RichTuiShell(renderer, renderer.root, {
    onScreenTab: (screen) => {
      state = { ...state, screen, scrollOffset: 0, chatDraft: "" }
      void refresh(shell)
    },
    onMeetingIndexChange: (index) => {
      state = { ...state, selectedMeetingIndex: index }
    },
    onMeetingOpen: (index) => {
      void (async () => {
        state = await executeSessionEffects(
          { type: "open_meeting", index },
          { state, listMeetings: deps.listMeetings, chatHistory },
        )
        await refresh(shell)
      })()
    },
    onChatSubmit: (text) => {
      void (async () => {
        if (!deps.onChatSubmit || !state.meetingId || chatPending) return
        const { scope, query } = parseChatSubmit(text, state.chatScope)
        if (!query.trim()) return
        chatHistory.push({ role: "user", content: text })
        chatPending = true
        await refresh(shell)
        chatHistory.push(
          await deps.onChatSubmit({ meetingId: state.meetingId, text: query, scope }),
        )
        chatPending = false
        shell.clearChatInput()
        await refresh(shell)
      })()
    },
  })

  await refresh(shell)

  const handleKey = async (event: KeyEvent) => {
    if (chatPending) return
    if (shell.isChatInputFocused()) return

    const sessionKey = keyEventToSessionKey(event)
    if (!sessionKey) return

    if (state.mode === "meetings_list" && (sessionKey === "j" || sessionKey === "k" || sessionKey === "enter")) {
      return
    }

    if (
      state.mode === "meeting_detail" &&
      state.screen === "chat" &&
      sessionKey.length === 1 &&
      !GLOBAL_SHORTCUTS.has(sessionKey)
    ) {
      shell.focusChat()
      return
    }

    if (sessionKey === "b" && state.mode === "meeting_detail") {
      const refreshed = await deps.listMeetings()
      state = createInitialMeetingsListSession(refreshed.length)
      await refresh(shell)
      return
    }

    const { state: nextState, action } = reduceInteractiveSession(state, sessionKey)
    state = nextState

    if (action.type === "quit") {
      renderer.destroy()
      return
    }

    if (action.type === "submit_chat") {
      return
    }

    state = await executeSessionEffects(action, {
      state,
      listMeetings: deps.listMeetings,
      chatHistory,
    })

    if (action.type === "set_screen" && state.screen === "chat") {
      await refresh(shell)
      shell.focusChat()
      return
    }

    await refresh(shell)
  }

  renderer.keyInput.on("keypress", (event) => {
    void handleKey(event)
  })

  if (deps.onTestDrive) {
    await deps.onTestDrive({
      pressSessionKey: async (key) => handleKey(sessionKeyToKeyEvent(key)),
      getState: () => state,
      getChatHistory: () => [...chatHistory],
      destroy: () => renderer.destroy(),
    })
  }

  await closePromise
  return 0
}
