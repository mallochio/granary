import { join } from "node:path"
import { appendFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"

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
import { Database } from "bun:sqlite"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { deleteMeeting } from "../storage/delete-meeting"
import { runOpenTuiInteractive } from "../tui/opentui-interactive"
import { createTuiModel } from "../tui/open-tui-app"
import { renderTuiModelText } from "../tui/open-tui-renderer"
import { stdout as processStdout } from "node:process"

export function buildMinimalRuntime(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  stdout: { write(text: string): void; isTTY?: boolean }
  runShellCommand?: (command: string[]) => Promise<void>
  runCli?: typeof runCli
}) {
  const store = () => new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())

  const renderMeeting = async (
    state: import("../tui/interactive-session").InteractiveSessionState,
    chatHistory: import("../tui/meeting-app-model").ChatMessageLine[],
    defaultScreen: MeetingScreen,
  ) => {
    if (state.mode === "meetings_list") {
      const meetings = await store().listMeetings()
      return createTuiModel({ meetings, selectedIndex: state.selectedMeetingIndex })
    }
    const meeting = await store().loadMeeting(state.meetingId!)
    try {
      const artifacts = await store().loadMeetingArtifacts(state.meetingId!)
      return createMeetingAppModel({
        meeting,
        artifacts,
        activeScreen: state.screen ?? defaultScreen,
        scrollOffset: state.scrollOffset,
        chatDraft: state.chatDraft,
        chatHistory,
      })
    } catch {
      return createMeetingAppModel({
        meeting,
        activeScreen: state.screen ?? defaultScreen,
        chatDraft: state.chatDraft,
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
        render: (state, chatHistory) => renderMeeting(state, chatHistory, screen),
        onChatSubmit: llm
          ? async (id, text) => {
              const meeting = await store().loadMeeting(id)
              const artifacts = await store().loadMeetingArtifacts(id)
              const { buildMeetingChatPrompt } = await import("../pipeline/build-chat-prompt")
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
      meetings.forEach((meeting, index) => {
        input.stdout.write(`${index}\t${meeting.id}\t${meeting.status}\t${meeting.title}\n`)
      })
      return { exitCode: 0 }
    },
    async memory(args) {
      if (args[1] !== "search" || !args[2]) return { exitCode: 1 }
      const db = new Database(join(input.granaryHome, "memory.db"))
      const memoryStore = new SqliteMemoryStore(db)
      const results = await hybridMemorySearch(memoryStore, { query: args.slice(2).join(" "), limit: 10 })
      for (const res of results) {
        input.stdout.write(`[${res.meetingId}] ${res.content}\n\n`)
      }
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
