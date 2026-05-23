import type { TuiModel } from "./open-tui-app"
import { renderTuiModelText } from "./open-tui-renderer"
import {
  createInitialMeetingSession,
  reduceInteractiveSession,
  type InteractiveSessionState,
} from "./interactive-session"
import type { ChatMessageLine } from "./meeting-app-model"

export async function runInteractiveOpen(input: {
  keys: string[]
  stdout: { write(text: string): void }
  initialState: InteractiveSessionState
  render(state: InteractiveSessionState, chatHistory: ChatMessageLine[]): Promise<TuiModel>
  onChatSubmit?: (text: string) => Promise<ChatMessageLine>
  listMeetings?: () => Promise<Array<{ id: string; title: string; status: string }>>
}): Promise<number> {
  let state = input.initialState
  const chatHistory: ChatMessageLine[] = []
  let keyIndex = 0

  const paint = async () => {
    const model = await input.render(state, chatHistory)
    input.stdout.write("\u001b[2J\u001b[H")
    input.stdout.write(renderTuiModelText(model) + "\n")
  }

  await paint()

  while (keyIndex < input.keys.length) {
    const key = input.keys[keyIndex++]
    const { state: nextState, action } = reduceInteractiveSession(state, key)
    state = nextState

    if (action.type === "quit") return 0

    if (action.type === "open_meeting" && input.listMeetings) {
      const meetings = await input.listMeetings()
      const meeting = meetings[action.index]
      if (meeting) state = createInitialMeetingSession(meeting.id, "overview")
    }

    if (action.type === "submit_chat" && input.onChatSubmit) {
      chatHistory.push({ role: "user", content: action.text })
      const reply = await input.onChatSubmit(action.text)
      chatHistory.push(reply)
    }

    await paint()
  }

  return 0
}

export async function runInteractiveOpenFromStdin(input: {
  stdout: { write(text: string): void }
  initialState: InteractiveSessionState
  render(state: InteractiveSessionState, chatHistory: ChatMessageLine[]): Promise<TuiModel>
  onChatSubmit?: (text: string) => Promise<ChatMessageLine>
  readLine: () => Promise<string | null>
}): Promise<number> {
  let state = input.initialState
  const chatHistory: ChatMessageLine[] = []

  const paint = async () => {
    const model = await input.render(state, chatHistory)
    input.stdout.write("\u001b[2J\u001b[H")
    input.stdout.write(renderTuiModelText(model) + "\n")
  }

  await paint()

  while (true) {
    const line = await input.readLine()
    if (line === null) return 0

    if (state.screen === "chat" && line.trim().length > 1) {
      const submit = reduceInteractiveSession({ ...state, chatDraft: line.trim() }, "enter")
      state = submit.state
      if (submit.action.type === "submit_chat" && input.onChatSubmit) {
        chatHistory.push({ role: "user", content: submit.action.text })
        chatHistory.push(await input.onChatSubmit(submit.action.text))
      }
      await paint()
      continue
    }

    for (const key of line.trim()) {
      const { state: nextState, action } = reduceInteractiveSession(state, key)
      state = nextState
      if (action.type === "quit") return 0
      if (action.type === "submit_chat" && input.onChatSubmit) {
        chatHistory.push({ role: "user", content: action.text })
        chatHistory.push(await input.onChatSubmit(action.text))
      }
    }

    await paint()
  }
}
