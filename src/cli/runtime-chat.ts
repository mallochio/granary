import type { ChatScope } from "../chat-scope"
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
  const id = resolveProviderConfig(env).llmProviderId
  return host.registry.llmProviders.get(id) ?? host.registry.llmProviders.get("demo")
}

export async function execChat(input: {
  args: string[]
  granaryHome: string
  env: Record<string, string | undefined>
  store: FileMeetingStore
  write: (text: string) => void
}): Promise<{ exitCode: number }> {
  const query = input.args.slice(2).join(" ")
  if (!query) {
    input.write("Usage: granary chat <meeting-id> <query> | granary chat --all <query>\n")
    return { exitCode: 1 }
  }
  const llm = await resolveLlm(input.env, input.granaryHome)
  if (!llm) {
    input.write("Error: No LLM provider configured.\n")
    return { exitCode: 1 }
  }
  const scope: ChatScope = input.args[1] === "--all" ? "all" : "meeting"
  const meetingId = scope === "meeting" ? input.args[1] : undefined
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
  return async (submit: { meetingId: string; text: string; scope: ChatScope }) => {
    try {
      const result = await runChat({ ...input, ...submit, query: submit.text })
      return { role: "assistant" as const, content: result.text, sources: result.sources }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      return { role: "assistant" as const, content: `Error: ${message}` }
    }
  }
}
