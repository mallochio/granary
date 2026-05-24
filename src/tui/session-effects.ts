import {
  type InteractiveAction,
  type InteractiveSessionState,
  createInitialMeetingSession,
} from "./interactive-session"
import type { ChatMessageLine } from "./meeting-app-model"

export async function executeSessionEffects(
  action: InteractiveAction,
  input: {
    state: InteractiveSessionState
    listMeetings?: () => Promise<Array<{ id: string; title: string; status: string }>>
    onChatSubmit?: (text: string) => Promise<ChatMessageLine>
    chatHistory: ChatMessageLine[]
  },
): Promise<InteractiveSessionState> {
  if (action.type === "open_meeting" && input.listMeetings) {
    const meetings = await input.listMeetings()
    const meeting = meetings[action.index]
    if (meeting) return createInitialMeetingSession(meeting.id, "overview")
    return input.state
  }

  if (action.type === "submit_chat" && input.onChatSubmit) {
    input.chatHistory.push({ role: "user", content: action.text })
    input.chatHistory.push(await input.onChatSubmit(action.text))
    return input.state
  }

  return input.state
}
