import { createCliRenderer } from "@opentui/core"
import type { KeyEvent } from "@opentui/core/lib/KeyHandler.js"

import { GranaryTheme } from "./granary-tui-theme"
import {
  createInitialMeetingSession,
  createInitialMeetingsListSession,
  reduceInteractiveSession,
  type InteractiveAction,
  type InteractiveSessionState,
} from "./interactive-session"
import type { ChatMessageLine } from "./meeting-app-model"
import { clearRenderableChildren } from "./opentui-mount"
import { mountRichTuiView } from "./rich-opentui-mount"
import type { RichTuiView } from "./rich-tui-view"

export type OpenTuiInteractiveDeps = {
  listMeetings: () => Promise<Array<{ id: string; title: string; status: string }>>
  render: (state: InteractiveSessionState, chatHistory: ChatMessageLine[]) => Promise<RichTuiView>
  onChatSubmit?: (meetingId: string, text: string) => Promise<ChatMessageLine>
  initialMeetingId?: string
  testing?: boolean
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

export async function applyInteractiveAction(
  action: InteractiveAction,
  input: {
    state: InteractiveSessionState
    listMeetings: OpenTuiInteractiveDeps["listMeetings"]
    chatHistory: ChatMessageLine[]
  },
): Promise<InteractiveSessionState> {
  if (action.type === "open_meeting") {
    const meetings = await input.listMeetings()
    const meeting = meetings[action.index]
    if (meeting) return createInitialMeetingSession(meeting.id, "overview")
  }

  return input.state
}

export async function runOpenTuiInteractive(deps: OpenTuiInteractiveDeps): Promise<number> {
  const meetings = await deps.listMeetings()
  let state = deps.initialMeetingId
    ? createInitialMeetingSession(deps.initialMeetingId, "overview")
    : createInitialMeetingsListSession(meetings.length)
  const chatHistory: ChatMessageLine[] = []
  let chatPending = false

  let resolveClose: () => void
  const closePromise = new Promise<void>((resolve) => {
    resolveClose = resolve
  })

  const renderer = await createCliRenderer({
    exitOnCtrlC: true,
    enableMouseMovement: true,
    useMouse: true,
    backgroundColor: GranaryTheme.bg,
    testing: deps.testing,
    onDestroy() {
      resolveClose!()
    },
  })

  const paint = async () => {
    clearRenderableChildren(renderer.root)
    const view = await deps.render(state, chatHistory)
    mountRichTuiView(renderer, renderer.root, {
      ...view,
      thinking: chatPending || view.thinking,
    })
  }

  await paint()

  const handleKey = async (event: KeyEvent) => {
    if (chatPending) return

    const sessionKey = keyEventToSessionKey(event)
    if (!sessionKey) return

    if (sessionKey === "b" && state.mode === "meeting_detail") {
      const refreshed = await deps.listMeetings()
      state = createInitialMeetingsListSession(refreshed.length)
      await paint()
      return
    }

    const { state: nextState, action } = reduceInteractiveSession(state, sessionKey)
    state = nextState

    if (action.type === "quit") {
      renderer.destroy()
      return
    }

    if (action.type === "submit_chat" && deps.onChatSubmit && state.meetingId) {
      chatHistory.push({ role: "user", content: action.text })
      chatPending = true
      await paint()
      chatHistory.push(await deps.onChatSubmit(state.meetingId, action.text))
      chatPending = false
      await paint()
      return
    }

    state = await applyInteractiveAction(action, {
      state,
      listMeetings: deps.listMeetings,
      chatHistory,
    })

    await paint()
  }

  renderer.keyInput.on("keypress", (event) => {
    void handleKey(event)
  })

  await closePromise
  return 0
}
