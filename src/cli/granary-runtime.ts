import { join } from "node:path"
import { appendFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { stdout as processStdout } from "node:process"
import { Database } from "bun:sqlite"

import { loadExtensionHost } from "../extension-api/load-extension-host"
import { buildCliRuntime } from "./index-runtime"
import { resolveProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"
import { createShellCommandRunner } from "./shell-command-runner"
import { doctor } from "./doctor"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { createMeetingAppModel, type MeetingScreen } from "../tui/meeting-app-model"
import { createFfprobeRunner } from "../utils/ffprobe-runner"
import { renameSpeakerAcrossArtifacts } from "../storage/rename-speaker-artifacts"
import { parseProcessArgs } from "./parse-process-args"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { deleteMeeting } from "../storage/delete-meeting"
import { runOpenTuiInteractive } from "../tui/opentui-interactive"
import { createTuiModel } from "../tui/open-tui-app"
import { renderTuiModelText } from "../tui/open-tui-renderer"
import { buildRichTuiViewFromSession } from "../tui/rich-tui-view"
import { buildMeetingChatPrompt, buildMemoryChatPrompt } from "../pipeline/build-chat-prompt"
import { exportMeetingBundle } from "./export-meeting"
import { computeProcessingProgress, formatProcessingProgress } from "../pipeline/processing-progress"

export function buildGranaryRuntime(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  stdout: { write(text: string): void; isTTY?: boolean }
  runShellCommand?: (command: string[]) => Promise<void>
  runCli?: typeof runCli
}) {
  const store = () => new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())

  const renderRich = async (
    state: import("../tui/interactive-session").InteractiveSessionState,
    chatHistory: import("../tui/meeting-app-model").ChatMessageLine[],
    defaultScreen: MeetingScreen,
  ) => {
    const meetings = await store().listMeetings()
    if (state.mode === "meetings_list") {
      return buildRichTuiViewFromSession({ state, meetings, chatHistory })
    }
    const meeting = await store().loadMeeting(state.meetingId!)
    const screen = state.screen ?? defaultScreen
    try {
      const artifacts = await store().loadMeetingArtifacts(state.meetingId!)
      return buildRichTuiViewFromSession({
        state: { ...state, screen },
        meetings,
        meeting,
        artifacts,
        chatHistory,
      })
    } catch {
      return buildRichTuiViewFromSession({
        state: { ...state, screen },
        meetings,
        meeting,
        chatHistory,
      })
    }
  }

  const runInteractiveTui = async (args: string[]) => {
    const isTTY = "isTTY" in input.stdout ? Boolean(input.stdout.isTTY) : Boolean(processStdout.isTTY)
    if (!isTTY) {
      return openText(args)
    }

    const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
    const providerConfig = resolveProviderConfig(input.env)
    const llm = extensionHost.registry.llmProviders.get(providerConfig.llmProviderId)
      ?? extensionHost.registry.llmProviders.get("demo")

    const positional = args.filter((value) => !value.startsWith("--"))
    const meetingId = positional[1]
    const screen = (positional[2] as MeetingScreen | undefined) ?? "overview"

    return {
      exitCode: await runOpenTuiInteractive({
        listMeetings: async () => store().listMeetings(),
        initialMeetingId: meetingId,
        render: (state, chatHistory) => renderRich(state, chatHistory, screen),
        onChatSubmit: llm
          ? async (id, text) => {
              const meeting = await store().loadMeeting(id)
              const artifacts = await store().loadMeetingArtifacts(id)
              const prompt = buildMeetingChatPrompt({
                meeting,
                timeline: artifacts.timeline,
                notes: artifacts.notes,
                query: text,
              })
              const response = await llm.complete({ prompt })
              const chatPath = join(input.granaryHome, "meetings", id, "chat.jsonl")
              await appendFile(chatPath, `${JSON.stringify({ role: "user", content: text, timestamp: new Date().toISOString() })}\n`)
              await appendFile(chatPath, `${JSON.stringify({ role: "assistant", content: response.text, timestamp: new Date().toISOString() })}\n`)
              return { role: "assistant", content: response.text }
            }
          : undefined,
      }),
    }
  }

  const openText = async (args: string[]) => {
    const positional = args.slice(1).filter((value) => !value.startsWith("--"))
    const meetingId = positional[0]
    const screen = (positional[1] as MeetingScreen | undefined) ?? "overview"

    if (!meetingId) {
      const model = createTuiModel({ meetings: await store().listMeetings() })
      input.stdout.write(`${renderTuiModelText(model)}\n`)
      return { exitCode: 0 }
    }

    const meeting = await store().loadMeeting(meetingId)
    try {
      const artifacts = await store().loadMeetingArtifacts(meetingId)
      const model = createMeetingAppModel({ meeting, artifacts, activeScreen: screen })
      input.stdout.write(`${renderTuiModelText(model)}\n`)
    } catch {
      const model = createMeetingAppModel({ meeting, activeScreen: "overview" })
      input.stdout.write(`${renderTuiModelText(model)}\n`)
    }
    return { exitCode: 0 }
  }

  return buildCliRuntime({
    granaryHome: input.granaryHome,
    runTui: runInteractiveTui,
    open: openText,
    async runCli(args, options) {
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const dbPath = join(input.granaryHome, "memory.db")
      const memoryStore = new SqliteMemoryStore(new Database(dbPath))
      const parsed = parseProcessArgs(args)
      return (input.runCli ?? runCli)(args, {
        ...options,
        registry: extensionHost.registry,
        extensionHost,
        providerConfig: resolveProviderConfig(input.env),
        runCommand: input.runShellCommand ?? (parsed?.demo ? undefined : createShellCommandRunner()),
        memoryStore,
      })
    },
    async doctor() {
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const result = await doctor({
        env: input.env,
        registry: extensionHost.registry,
        async hasCommand(command) {
          return spawnSync("which", [command]).status === 0
        },
      })
      for (const check of result.checks) {
        const label = check.name === "interhuman_stub_warning"
          ? "warn INTERHUMAN_API_KEY missing — social provider will fail without a key"
          : `${check.ok ? "ok" : check.required === false ? "warn" : "missing"} ${check.name}`
        input.stdout.write(`${label}\n`)
      }
      return { exitCode: result.ok ? 0 : 1 }
    },
    async importMedia(args) {
      const mediaPath = args[1]
      if (!mediaPath) return { exitCode: 1 }
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const meeting = await store().importMedia(mediaPath, { id: crypto.randomUUID(), title: args[2] ?? "Meeting" })
      await extensionHost.emit({ name: "meeting.imported", meeting, meetingPath: meeting.localPath })
      input.stdout.write(`${meeting.id}\n`)
      return { exitCode: 0 }
    },
    async listMeetings() {
      const meetings = await store().listMeetings()
      if (meetings.length === 0) {
        input.stdout.write("No meetings. Run: granary import <media-path>\n")
        return { exitCode: 0 }
      }
      for (const meeting of meetings) {
        input.stdout.write(`${meeting.id}\t${meeting.status}\t${meeting.title}\n`)
      }
      return { exitCode: 0 }
    },
    async memory(args) {
      if (args[1] !== "search" || !args[2]) {
        input.stdout.write("Usage: granary memory search <query>\n")
        return { exitCode: 1 }
      }
      const db = new Database(join(input.granaryHome, "memory.db"))
      const memoryStore = new SqliteMemoryStore(db)
      const results = await hybridMemorySearch(memoryStore, { query: args.slice(2).join(" "), limit: 10 })
      if (results.length === 0) {
        input.stdout.write("No results found.\n")
        return { exitCode: 0 }
      }
      for (const res of results) {
        input.stdout.write(`[${res.meetingId}] ${res.content}\n\n`)
      }
      return { exitCode: 0 }
    },
    async chat(args) {
      const query = args.slice(2).join(" ")
      if (!query) {
        input.stdout.write("Usage: granary chat <meeting-id> <query> | granary chat --all <query>\n")
        return { exitCode: 1 }
      }

      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const providerConfig = resolveProviderConfig(input.env)
      const llm = extensionHost.registry.llmProviders.get(providerConfig.llmProviderId)
        ?? extensionHost.registry.llmProviders.get("demo")
      if (!llm) {
        input.stdout.write("Error: No LLM provider configured.\n")
        return { exitCode: 1 }
      }

      let prompt = ""
      let meetingChatPath: string | undefined

      if (args[1] === "--all") {
        const memoryStore = new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db")))
        const results = await hybridMemorySearch(memoryStore, { query, limit: 15 })
        prompt = buildMemoryChatPrompt({ query, memory: results })
      } else {
        const meetingId = args[1]
        let meeting
        try {
          meeting = await store().loadMeeting(meetingId)
        } catch {
          input.stdout.write(`Meeting ${meetingId} not found.\n`)
          return { exitCode: 1 }
        }
        let artifacts
        try {
          artifacts = await store().loadMeetingArtifacts(meetingId)
        } catch {
          input.stdout.write(`Meeting ${meeting.title} is not processed. Run: granary process ${meeting.id}\n`)
          return { exitCode: 1 }
        }
        prompt = buildMeetingChatPrompt({
          meeting,
          timeline: artifacts.timeline,
          notes: artifacts.notes,
          query,
        })
        meetingChatPath = join(input.granaryHome, "meetings", meetingId, "chat.jsonl")
      }

      input.stdout.write("Thinking...\n")
      try {
        const response = await llm.complete({ prompt })
        input.stdout.write(`\n${response.text}\n`)
        if (meetingChatPath) {
          await appendFile(meetingChatPath, `${JSON.stringify({ role: "user", content: query, timestamp: new Date().toISOString() })}\n`)
          await appendFile(meetingChatPath, `${JSON.stringify({ role: "assistant", content: response.text, timestamp: new Date().toISOString() })}\n`)
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        input.stdout.write(`Error: ${message}\n`)
        return { exitCode: 1 }
      }
      return { exitCode: 0 }
    },
    async logs(args) {
      const meetingId = args[1]
      if (!meetingId) {
        input.stdout.write("Usage: granary logs <meeting-id>\n")
        return { exitCode: 1 }
      }
      const logPath = join(input.granaryHome, "meetings", meetingId, "analysis", "processing-log.jsonl")
      try {
        const logText = await Bun.file(logPath).text()
        input.stdout.write(logText)
        const entries = logText
          .trim()
          .split("\n")
          .filter(Boolean)
          .map((line) => JSON.parse(line) as { stage: string; status: string })
        input.stdout.write(`\n${formatProcessingProgress(computeProcessingProgress(entries))}\n`)
      } catch {
        input.stdout.write(`No processing log for ${meetingId}\n`)
        return { exitCode: 1 }
      }
      return { exitCode: 0 }
    },
    async exportMeeting(args) {
      const meetingId = args[1]
      const outputPath = args[2]
      if (!meetingId || !outputPath) {
        input.stdout.write("Usage: granary export <meeting-id> <output.md>\n")
        return { exitCode: 1 }
      }
      await exportMeetingBundle({
        meetingPath: join(input.granaryHome, "meetings", meetingId),
        outputPath,
      })
      input.stdout.write(`Exported ${outputPath}\n`)
      return { exitCode: 0 }
    },
    async deleteMeeting(args) {
      const meetingId = args[1]
      if (!meetingId) return { exitCode: 1 }
      await deleteMeeting({ granaryHome: input.granaryHome, meetingId })
      input.stdout.write(`Deleted ${meetingId}\n`)
      return { exitCode: 0 }
    },
    async renameSpeaker(args) {
      const [, meetingId, speakerId, ...labelParts] = args
      const label = labelParts.join(" ").trim()
      if (!meetingId || !speakerId || !label) return { exitCode: 1 }
      const meetingRoot = join(input.granaryHome, "meetings", meetingId)
      await renameSpeakerAcrossArtifacts({ meetingPath: meetingRoot, speakerId, label })
      input.stdout.write(`${speakerId} -> ${label}\n`)
      return { exitCode: 0 }
    },
  })
}
