import { join } from "node:path"

import type { ExtensionRegistry } from "../extension-api/extension-registry"
import { processMeeting } from "../pipeline/process-meeting"
import { resolveProcessProviders } from "./process-providers"
import type { ProviderConfig } from "./provider-config"

type RunCliOptions = {
  granaryHome: string
  runCommand?: (command: string[]) => Promise<void>
  registry?: ExtensionRegistry
  providerConfig?: ProviderConfig
}

export async function runCli(args: string[], options: RunCliOptions): Promise<{ exitCode: number }> {
  if (args[0] !== "process") return { exitCode: 1 }

  const meetingPath = join(options.granaryHome, "meetings", args[1])
  const providers = args[2] === "--demo" || !options.registry || !options.providerConfig
    ? demoProviders()
    : resolveProcessProviders(options.registry, options.providerConfig)

  await processMeeting({
    meetingPath,
    runCommand: options.runCommand ?? (async () => {}),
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
    socialAnalysisProvider: {
      async analyzeClip() {
        return { signals: [{ signal: "engagement", startMs: 0, endMs: 1000, probability: "high" }] }
      },
    },
    llmProvider: { async complete() { return { text: "Demo summary" } } },
  }
}
