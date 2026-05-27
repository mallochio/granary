import type { ChatScope } from "../chat-scope"
import { loadGranaryConfig } from "../config/granary-config"
import type { LlmProvider } from "../extension-api/extension-registry"
import { loadExtensionHost } from "../extension-api/load-extension-host"
import type { FileMeetingStore } from "../storage/file-meeting-store"
import { resolveProviderConfig } from "./provider-config"
import { type ChatResult, runChat } from "./run-granary-chat"

export async function resolveLlm(
  env: Record<string, string | undefined>,
  granaryHome: string,
): Promise<LlmProvider | undefined> {
  const host = await loadExtensionHost(env, granaryHome)
  const id = resolveProviderConfig(env, await loadGranaryConfig(granaryHome)).llmProviderId
  return host.registry.llmProviders.get(id) ?? host.registry.llmProviders.get("demo")
}

export async function execChat(input: {
  args: string[]
  granaryHome: string
  env: Record<string, string | undefined>
  store: FileMeetingStore
  write: (text: string) => void
  isTTY?: boolean
  llmProvider?: LlmProvider
  runChatTui?: () => Promise<number>
}): Promise<{ exitCode: number }> {
  if (input.args.includes("--tui")) {
    if (!input.runChatTui) {
      input.write("Chat TUI is unavailable.\n")
      return { exitCode: 1 }
    }
    const isTTY = input.isTTY ?? false
    if (!isTTY) {
      input.write("granary chat --tui requires a TTY.\n")
      return { exitCode: 1 }
    }
    return { exitCode: await input.runChatTui() }
  }

  const filtered = input.args.filter((value) => value !== "--tui")
  const query = filtered.slice(2).join(" ")
  if (!query) {
    input.write("Usage: granary chat [--tui] <meeting-id> <query> | granary chat [--tui] --all <query>\n")
    return { exitCode: 1 }
  }
  const llm = input.llmProvider ?? await resolveLlm(input.env, input.granaryHome)
  if (!llm) {
    input.write("Error: No LLM provider configured.\n")
    return { exitCode: 1 }
  }
  const scope: ChatScope = filtered[1] === "--all" ? "all" : "meeting"
  const meetingId = scope === "meeting" ? filtered[1] : undefined
  input.write("Thinking...\n")
  try {
    writeChatResult(input.write, await runChat({
      granaryHome: input.granaryHome,
      store: input.store,
      llm,
      scope,
      meetingId,
      query,
    }))
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    input.write(`Error: ${message}\n`)
    return { exitCode: 1 }
  }
  return { exitCode: 0 }
}

export function writeChatResult(write: (text: string) => void, result: ChatResult) {
  write(`\n${result.text}\n`)
  if (!result.sources?.length) return
  write("\nSources:\n")
  for (const source of result.sources) write(`  • ${source.meetingTitle}: ${source.snippet}\n`)
}

export function makeChatSubmit(input: {
  granaryHome: string
  store: FileMeetingStore
  llm: LlmProvider
}) {
  return async (submit: { meetingId: string; text: string; scope: ChatScope; history?: Array<{ role: "user" | "assistant"; content: string }> }) => {
    try {
      const result = await runChat({ ...input, ...submit, query: submit.text, history: submit.history })
      return { role: "assistant" as const, content: result.text, sources: result.sources }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      return { role: "assistant" as const, content: `Error: ${message}` }
    }
  }
}
