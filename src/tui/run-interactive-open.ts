import {
  type InteractiveSessionState,
  reduceInteractiveSession,
} from "./interactive-session"
import type { ChatMessageLine } from "./meeting-app-model"
import type { TuiModel } from "./open-tui-app"
import { renderTuiModelText } from "./open-tui-renderer"
import { executeSessionEffects } from "./session-effects"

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
    input.stdout.write(`${renderTuiModelText(model)}\n`)
  }

  await paint()

  while (keyIndex < input.keys.length) {
    const key = input.keys[keyIndex++]
    const { state: nextState, action } = reduceInteractiveSession(state, key)
    state = nextState

    if (action.type === "quit") return 0

    state = await executeSessionEffects(action, {
      state,
      listMeetings: input.listMeetings,
      onChatSubmit: input.onChatSubmit,
      chatHistory,
    })

    await paint()
  }

  return 0
}
