import { join } from "node:path"

import { loadGranaryConfig } from "../config/granary-config"
import type { ExtensionHost } from "../extension-api/extension-host"
import type { ExtensionRegistry } from "../extension-api/extension-registry"
import type { MeetingMemoryStore } from "../memory/memory-store"
import { processMeeting } from "../pipeline/process-meeting"
import { parseProcessArgs } from "./parse-process-args"
import { resolveProcessProviders } from "./process-providers"
import type { ProviderConfig } from "./provider-config"

type RunCliOptions = {
  granaryHome: string
  runCommand?: (command: string[]) => Promise<void>
  registry?: ExtensionRegistry
  extensionHost?: ExtensionHost
  providerConfig?: ProviderConfig
  memoryStore?: MeetingMemoryStore
}

export async function runCli(args: string[], options: RunCliOptions): Promise<{ exitCode: number }> {
  const parsed = parseProcessArgs(args)
  if (!parsed) return { exitCode: 1 }

  const meetingPath = join(options.granaryHome, "meetings", parsed.meetingId)

  if (parsed.dryRun) {
    await processMeeting({
      meetingPath,
      from: parsed.from,
      dryRun: true,
      memoryStore: options.memoryStore,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [], segments: [] } } },
      llmProvider: { async complete() { return { text: "" } } },
    })
    return { exitCode: 0 }
  }

  const fileConfig = await loadGranaryConfig(options.granaryHome)
  const providers = parsed.demo || !options.registry || !options.providerConfig
    ? demoProviders()
    : resolveProcessProviders(options.registry, options.providerConfig)

  await processMeeting({
    meetingPath,
    granaryHome: options.granaryHome,
    from: parsed.from,
    notesSystemPrompt: fileConfig.llm?.systemPrompt,
    runCommand: options.runCommand ?? (async () => {}),
    memoryStore: options.memoryStore,
    extensionHost: options.extensionHost,
    ...providers,
  })
  return { exitCode: 0 }
}

function demoProviders() {
  return {
    transcriptionProvider: {
      async transcribe() {
        return {
          speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }],
          segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "Demo transcript" }],
        }
      },
    },
    llmProvider: { async complete() { return { text: "Demo summary" } } },
  }
}
