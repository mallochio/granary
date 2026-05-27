import { Database } from "bun:sqlite"
import { appendFile } from "node:fs/promises"
import { join } from "node:path"

import type { ChatScope } from "../chat-scope"
import { loadGranaryConfig } from "../config/granary-config"
import type { LlmProvider } from "../extension-api/extension-registry"
import { hybridMemorySearch } from "../memory/hybrid-search"
import type { MemorySearchResult } from "../memory/memory-store"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { DEFAULT_CHAT_SYSTEM_PROMPT, buildMeetingChatPrompt, buildMemoryChatPrompt } from "../pipeline/build-chat-prompt"
import type { FileMeetingStore } from "../storage/file-meeting-store"
import type { ChatMessageLine } from "../tui/meeting-app-model"

export type { ChatScope } from "../chat-scope"

export type ChatSource = { meetingTitle: string; snippet: string }

export type ChatResult = { text: string; sources?: ChatSource[] }

const MEMORY_LIMIT = 15
const SOURCE_MAX = 3
const SNIPPET_MAX = 80

export function formatChatSources(results: MemorySearchResult[]): ChatSource[] {
  return results.slice(0, SOURCE_MAX).map((res) => ({
    meetingTitle:
      typeof res.metadata.meetingTitle === "string" ? res.metadata.meetingTitle : res.meetingId,
    snippet:
      res.content.length > SNIPPET_MAX
        ? `${res.content.slice(0, SNIPPET_MAX - 3)}...`
        : res.content,
  }))
}

export async function runChat(input: {
  granaryHome: string
  store: FileMeetingStore
  llm: LlmProvider
  scope: ChatScope
  meetingId?: string
  query: string
  history?: ChatMessageLine[]
}): Promise<ChatResult> {
  const built = await buildChatPrompt(input)
  const config = await loadGranaryConfig(input.granaryHome)
  const text = (await input.llm.complete({
    prompt: built.prompt,
    system: config.llm?.systemPrompt ?? DEFAULT_CHAT_SYSTEM_PROMPT,
  })).text
  if (built.chatPath) await appendChatTurn(built.chatPath, input.query, text)
  const sources = input.scope === "all" ? formatChatSources(built.memory) : undefined
  return { text, sources }
}

async function buildChatPrompt(input: {
  granaryHome: string
  store: FileMeetingStore
  scope: ChatScope
  meetingId?: string
  query: string
  history?: ChatMessageLine[]
}): Promise<{ prompt: string; chatPath?: string; memory: MemorySearchResult[] }> {
  if (input.scope === "all") {
    const memoryStore = new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db")))
    const memory = await hybridMemorySearch(memoryStore, { query: input.query, limit: MEMORY_LIMIT })
    return { prompt: buildMemoryChatPrompt({ query: input.query, memory, history: input.history }), memory }
  }
  const meetingId = input.meetingId
  if (!meetingId) throw new Error("Meeting id is required for per-meeting chat.")
  const meeting = await input.store.loadMeeting(meetingId).catch(() => {
    throw new Error(`Meeting ${meetingId} not found.`)
  })
  const artifacts = await input.store.loadMeetingArtifacts(meetingId).catch(() => {
    throw new Error(`Meeting ${meeting.title} is not processed. Run: granary process ${meeting.id}`)
  })
  return {
    prompt: buildMeetingChatPrompt({
      meeting,
      timeline: artifacts.timeline,
      notes: artifacts.notes,
      query: input.query,
      history: input.history,
    }),
    chatPath: join(input.granaryHome, "meetings", meetingId, "chat.jsonl"),
    memory: [],
  }
}

async function appendChatTurn(path: string, query: string, reply: string) {
  const timestamp = new Date().toISOString()
  await appendFile(path, `${JSON.stringify({ role: "user", content: query, timestamp })}\n`)
  await appendFile(path, `${JSON.stringify({ role: "assistant", content: reply, timestamp })}\n`)
}
