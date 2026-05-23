import type { ChatScope } from "../chat-scope"

export function parseChatSubmit(text: string, chatScope: ChatScope): { scope: ChatScope; query: string } {
  const trimmed = text.trim()
  if (trimmed.startsWith("/all")) {
    const rest = trimmed.slice(4).trimStart()
    return { scope: "all", query: rest.length > 0 ? rest : trimmed }
  }
  return { scope: chatScope, query: trimmed }
}
