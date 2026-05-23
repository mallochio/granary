import { Database } from "bun:sqlite"
import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { stdout as processStdout } from "node:process"

import { loadExtensionHost } from "../extension-api/load-extension-host"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { computeProcessingProgress, formatProcessingProgress } from "../pipeline/processing-progress"
import { deleteMeeting } from "../storage/delete-meeting"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { renameSpeakerAcrossArtifacts } from "../storage/rename-speaker-artifacts"
import { runChatOpenTui } from "../tui/chat-opentui"
import { type MeetingScreen, createMeetingAppModel } from "../tui/meeting-app-model"
import { createTuiModel } from "../tui/open-tui-app"
import { renderTuiModelText } from "../tui/open-tui-renderer"
import { runOpenTuiInteractive } from "../tui/opentui-interactive"
import { buildRichTuiViewFromSession } from "../tui/rich-tui-view"
import { createFfprobeRunner } from "../utils/ffprobe-runner"
import {
  runDaemonCommand,
  runDaemonRecordCommand,
  runSkipCommand,
  runSnoozeCommand,
  runStatusCommand,
  runStopCommand,
} from "./daemon-commands"
import { doctor } from "./doctor"
import { exportMeetingBundle } from "./export-meeting"
import { type CmdCtx, runConfig, runImportIcs, runMeet, runOpenMedia } from "./granary-extended-commands"
import { buildCliRuntime } from "./index-runtime"
import { parseProcessArgs } from "./parse-process-args"
import { resolveProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"
import { execChat, makeChatSubmit, resolveLlm } from "./runtime-chat"
import { createShellCommandRunner } from "./shell-command-runner"
import { GRANARY_VERSION } from "./version"

export function buildGranaryRuntime(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  stdout: { write(text: string): void; isTTY?: boolean }
  runShellCommand?: (command: string[]) => Promise<void>
  runCli?: typeof runCli
}) {
  const store = () => new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())
  const cmdCtx = (): CmdCtx => ({
    granaryHome: input.granaryHome,
    env: input.env,
    stdout: input.stdout,
    runShellCommand: input.runShellCommand ?? createShellCommandRunner(),
    runCli: input.runCli ?? runCli,
  })

  const renderRich = async (
    state: import("../tui/interactive-session").InteractiveSessionState,
    chatHistory: import("../tui/meeting-app-model").ChatMessageLine[],
    defaultScreen: MeetingScreen,
  ) => {
    const meetings = await store().listMeetings()
    if (state.mode === "meetings_list") {
      return buildRichTuiViewFromSession({ state, meetings, chatHistory })
    }
    const meetingId = state.meetingId
    if (!meetingId) return buildRichTuiViewFromSession({ state, meetings, chatHistory })
    const meeting = await store().loadMeeting(meetingId)
    const screen = state.screen ?? defaultScreen
    try {
      const artifacts = await store().loadMeetingArtifacts(meetingId)
      return buildRichTuiViewFromSession({
        state: { ...state, screen },
        meetings,
        meeting,
        artifacts,
        chatHistory,
      })
    } catch {
      return buildRichTuiViewFromSession({ state: { ...state, screen }, meetings, meeting, chatHistory })
    }
  }

  const runInteractiveTui = async (args: string[]) => {
    const isTTY = "isTTY" in input.stdout ? Boolean(input.stdout.isTTY) : Boolean(processStdout.isTTY)
    if (!isTTY) return openText(args)

    const llm = await resolveLlm(input.env, input.granaryHome)
    const positional = args.filter((value) => !value.startsWith("--"))
    const meetingId = positional[1]
    const screen = (positional[2] as MeetingScreen | undefined) ?? "overview"

    return {
      exitCode: await runOpenTuiInteractive({
        listMeetings: async () => store().listMeetings(),
        initialMeetingId: meetingId,
        render: (state, chatHistory) => renderRich(state, chatHistory, screen),
        onChatSubmit: llm ? makeChatSubmit({ granaryHome: input.granaryHome, store: store(), llm }) : undefined,
      }),
    }
  }

  const openText = async (args: string[]) => {
    const positional = args.slice(1).filter((value) => !value.startsWith("--"))
    const meetingId = positional[0]
    const screen = (positional[1] as MeetingScreen | undefined) ?? "overview"

    if (!meetingId) {
      input.stdout.write(`${renderTuiModelText(createTuiModel({ meetings: await store().listMeetings() }))}\n`)
      return { exitCode: 0 }
    }

    const meeting = await store().loadMeeting(meetingId)
    try {
      const artifacts = await store().loadMeetingArtifacts(meetingId)
      const model = createMeetingAppModel({ meeting, artifacts, activeScreen: screen })
      input.stdout.write(`${renderTuiModelText(model)}\n`)
    } catch {
      input.stdout.write(`${renderTuiModelText(createMeetingAppModel({ meeting, activeScreen: "overview" }))}\n`)
    }
    return { exitCode: 0 }
  }

  return buildCliRuntime({
    granaryHome: input.granaryHome,
    status: () => runStatusCommand({ granaryHome: input.granaryHome, stdout: input.stdout }),
    daemon: (args) => runDaemonCommand({ granaryHome: input.granaryHome, env: input.env, args, stdout: input.stdout }),
    skip: (args) => runSkipCommand({ granaryHome: input.granaryHome, args, stdout: input.stdout }),
    snooze: (args) => runSnoozeCommand({ granaryHome: input.granaryHome, args, stdout: input.stdout }),
    stop: () => runStopCommand({ granaryHome: input.granaryHome, stdout: input.stdout }),
    browse: async (args) => {
      input.stdout.write("Note: granary browse is the legacy meeting TUI. Use granary chat --tui for chat.\n")
      return runInteractiveTui(args)
    },
    runTui: runInteractiveTui,
    open: openText,
    async runCli(args, options) {
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const parsed = parseProcessArgs(args)
      return (input.runCli ?? runCli)(args, {
        ...options,
        registry: extensionHost.registry,
        extensionHost,
        providerConfig: resolveProviderConfig(input.env),
        runCommand: input.runShellCommand ?? (parsed?.demo ? undefined : createShellCommandRunner()),
        memoryStore: new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db"))),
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
      const memoryStore = new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db")))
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
    chat(args) {
      const isTTY = "isTTY" in input.stdout ? Boolean(input.stdout.isTTY) : Boolean(processStdout.isTTY)
      return execChat({
        args,
        granaryHome: input.granaryHome,
        env: input.env,
        store: store(),
        write: input.stdout.write.bind(input.stdout),
        isTTY,
        runChatTui: async () => {
          const llm = await resolveLlm(input.env, input.granaryHome)
          if (!llm) {
            input.stdout.write("Error: No LLM provider configured.\n")
            return 1
          }
          const positional = args.filter((value) => !value.startsWith("--"))
          const meetingId = positional[1] !== "--all" ? positional[1] : undefined
          return runChatOpenTui({
            granaryHome: input.granaryHome,
            meetingId,
            initialScope: positional[1] === "--all" ? "all" : meetingId ? "meeting" : "all",
            listMeetings: async () => store().listMeetings(),
            onSubmit: async (submit) => {
              const result = await import("./run-granary-chat").then(({ runChat }) =>
                runChat({
                  granaryHome: input.granaryHome,
                  store: store(),
                  llm,
                  scope: submit.scope,
                  meetingId: submit.meetingId,
                  query: submit.text,
                }),
              )
              return { role: "assistant" as const, content: result.text, sources: result.sources }
            },
          })
        },
      })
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
      await exportMeetingBundle({ meetingPath: join(input.granaryHome, "meetings", meetingId), outputPath })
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
      await renameSpeakerAcrossArtifacts({
        meetingPath: join(input.granaryHome, "meetings", meetingId),
        speakerId,
        label,
      })
      input.stdout.write(`${speakerId} -> ${label}\n`)
      return { exitCode: 0 }
    },
    async version() {
      input.stdout.write(`granary ${GRANARY_VERSION}\n`)
      return { exitCode: 0 }
    },
    meet: (args) => runMeet(cmdCtx(), args),
    record: (args) => runDaemonRecordCommand({ granaryHome: input.granaryHome, args, stdout: input.stdout }),
    config: (args) => runConfig(cmdCtx(), args),
    importIcs: (args) => runImportIcs(cmdCtx(), args),
    openMedia: (args) => runOpenMedia(cmdCtx(), args),
  })
}
