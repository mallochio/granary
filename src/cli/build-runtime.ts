/**
 * Legacy full runtime for test compatibility.
 *
 * This duplicates many handlers from granary-runtime.ts.
 * Prefer using buildGranaryRuntime for all production paths.
 * This file exists only to support legacy test harnesses that
 * need stdin-interactive open and other pre-v0.2 features.
 *
 * TODO (M5): Extract shared helpers into a common module and
 * reduce this file to thin wrappers over buildGranaryRuntime.
 */

import { spawn, spawnSync } from "node:child_process"
import { appendFile } from "node:fs/promises"
import { join } from "node:path"

import { loadExtensionHost } from "../extension-api/load-extension-host"
import { createFfmpegRecordingProvider } from "../recording/ffmpeg-recorder"
import type { RecordingProvider } from "../recording/recording-provider"
import { FileMeetingStore } from "../storage/file-meeting-store"
import type { TuiModel } from "../tui/open-tui-app"
import { doctor } from "./doctor"
import { buildCliRuntime } from "./index-runtime"
import { runMeetCommand } from "./meet-commands"
import { resolveProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"
import { createShellCommandRunner } from "./shell-command-runner"

import { Database } from "bun:sqlite"
import { getConfigValue, loadGranaryConfig, saveGranaryConfig, setConfigValue } from "../config/granary-config"
import type { LlmProvider } from "../extension-api/extension-registry"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { renameSpeakerAcrossArtifacts } from "../storage/rename-speaker-artifacts"
import { type MeetingScreen, createMeetingAppModel } from "../tui/meeting-app-model"
import { createTuiModel } from "../tui/open-tui-app"
import { renderTuiModelText } from "../tui/open-tui-renderer"
import { createFfprobeRunner } from "../utils/ffprobe-runner"
import { parseProcessArgs } from "./parse-process-args"

import { hybridMemorySearch } from "../memory/hybrid-search"
import { buildMeetingChatPrompt, buildMemoryChatPrompt } from "../pipeline/build-chat-prompt"
import { computeProcessingProgress, formatProcessingProgress } from "../pipeline/processing-progress"
import { deleteMeeting } from "../storage/delete-meeting"
import { detectMeetingMedia } from "../storage/meeting-media"
import { createInitialMeetingSession, createInitialMeetingsListSession } from "../tui/interactive-session"
import { runInteractiveOpenFromStdin } from "../tui/run-interactive-open"
import { exportMeetingBundle } from "./export-meeting"
import { parseIcsMeetingMetadata } from "./import-ics"
import { buildOpenMediaCommand } from "./open-media"

export function buildDefaultRuntime(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  stdout: { write(text: string): void }
  runShellCommand?: (command: string[]) => Promise<void>
  runCli?: typeof runCli
  renderTui?: (model: TuiModel) => Promise<void> | void
  recordingProvider?: RecordingProvider
  llmProvider?: LlmProvider
  readInteractiveLine?: () => Promise<string | null>
}) {
  return buildCliRuntime({
    granaryHome: input.granaryHome,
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
    async open(args) {
      const interactive = args.includes("--interactive")
      const positional = args.slice(1).filter((value) => !value.startsWith("--"))
      const meetingId = positional[0]
      const screen = (positional[1] as MeetingScreen | undefined) ?? "overview"
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())

      const renderMeeting = async (state: import("../tui/interactive-session").InteractiveSessionState, chatHistory: import("../tui/meeting-app-model").ChatMessageLine[]) => {
        if (state.mode === "meetings_list") {
          const meetings = await store.listMeetings()
          return createTuiModel({ meetings, selectedIndex: state.selectedMeetingIndex })
        }
        const detailMeetingId = state.meetingId
        if (!detailMeetingId) {
          const meetings = await store.listMeetings()
          return createTuiModel({ meetings, selectedIndex: state.selectedMeetingIndex })
        }
        const meeting = await store.loadMeeting(detailMeetingId)
        try {
          const artifacts = await store.loadMeetingArtifacts(detailMeetingId)
          return createMeetingAppModel({
            meeting,
            artifacts,
            activeScreen: state.screen,
            scrollOffset: state.scrollOffset,
            chatDraft: state.chatDraft,
            chatHistory,
          })
        } catch {
          return createMeetingAppModel({ meeting, activeScreen: state.screen, chatDraft: state.chatDraft, chatHistory })
        }
      }

      if (interactive) {
        if (!meetingId) {
          const meetings = await store.listMeetings()
          const exitCode = await runInteractiveOpenFromStdin({
            stdout: input.stdout,
            initialState: createInitialMeetingsListSession(meetings.length),
            render: renderMeeting,
            readLine: input.readInteractiveLine ?? (async () => null),
          })
          return { exitCode }
        }

        const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
        const llm = input.llmProvider ?? extensionHost.registry.llmProviders.get(resolveProviderConfig(input.env).llmProviderId) ?? extensionHost.registry.llmProviders.get("demo")
        const meetingPath = join(input.granaryHome, "meetings", meetingId)
        const chatPath = join(meetingPath, "chat.jsonl")

        const exitCode = await runInteractiveOpenFromStdin({
          stdout: input.stdout,
          initialState: createInitialMeetingSession(meetingId, screen),
          render: renderMeeting,
          readLine: input.readInteractiveLine ?? (async () => null),
          onChatSubmit: llm
            ? async (text) => {
                const meeting = await store.loadMeeting(meetingId)
                const artifacts = await store.loadMeetingArtifacts(meetingId)
                const prompt = buildMeetingChatPrompt({ meeting, timeline: artifacts.timeline, notes: artifacts.notes, query: text })
                const response = await llm.complete({ prompt })
                await appendFile(chatPath, `${JSON.stringify({ role: "user", content: text, timestamp: new Date().toISOString() })}\n`)
                await appendFile(chatPath, `${JSON.stringify({ role: "assistant", content: response.text, timestamp: new Date().toISOString(), citations: [] })}\n`)
                return { role: "assistant", content: response.text }
              }
            : undefined,
        })
        return { exitCode }
      }

      if (!meetingId) {
        const model = createTuiModel({ meetings: await store.listMeetings() })
        if (input.renderTui) {
          await input.renderTui(model)
        } else {
          input.stdout.write(`${renderTuiModelText(model)}\n`)
        }
        return { exitCode: 0 }
      }
      const meeting = await store.loadMeeting(meetingId)
      try {
        const artifacts = await store.loadMeetingArtifacts(meetingId)
        const model = createMeetingAppModel({ meeting, artifacts, activeScreen: screen })
        if (input.renderTui) {
          await input.renderTui(model)
        } else {
          input.stdout.write(`${renderTuiModelText(model)}\n`)
        }
      } catch {
        const model = createMeetingAppModel({ meeting, activeScreen: "overview" })
        if (input.renderTui) {
          await input.renderTui(model)
        } else {
          input.stdout.write(`${meeting.title}\nstatus: ${meeting.status}\nRun: granary process ${meeting.id} --demo\n`)
        }
      }
      return { exitCode: 0 }
    },
    async listMeetings() {
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
      const meetings = await store.listMeetings()
      if (meetings.length === 0) {
        input.stdout.write("No meetings imported.\n")
        return { exitCode: 0 }
      }
      for (const meeting of meetings) {
        const duration = meeting.durationMs ? ` ${Math.round(meeting.durationMs / 60_000)}m` : ""
        input.stdout.write(`${meeting.id}\t${meeting.status}\t${meeting.title}${duration}\n`)
      }
      return { exitCode: 0 }
    },
    async importMedia(args) {
      const mediaPath = args[1]
      if (!mediaPath) return { exitCode: 1 }
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())
      const meeting = await store.importMedia(mediaPath, { id: crypto.randomUUID(), title: args[2] ?? "Meeting" })
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      await extensionHost.emit({ name: "meeting.imported", meeting, meetingPath: meeting.localPath })
      input.stdout.write(`${meeting.id}\n`)
      return { exitCode: 0 }
    },
    async meet(args) {
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const dbPath = join(input.granaryHome, "memory.db")
      const memoryStore = new SqliteMemoryStore(new Database(dbPath))
      return runMeetCommand({
        granaryHome: input.granaryHome,
        args,
        stdout: input.stdout,
        runCommand: input.runShellCommand ?? (async () => {}),
        platform: process.platform,
        extensionHost,
        registry: extensionHost.registry,
        providerConfig: resolveProviderConfig(input.env),
        memoryStore,
      })
    },
    async record(args) {
      if (process.platform !== "darwin") {
        input.stdout.write("Recording is only supported on macOS in this release. Use: granary import <media-path>\n")
        return { exitCode: 1 }
      }
      const title = args[1] ?? "Meeting"
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())
      
      const provider = input.recordingProvider ?? createFfmpegRecordingProvider({
        osPlatform: process.platform,
        runCommand: async () => ({ exitCode: 0, stderr: "" }), // Will wire real shell runner when not mocked
        spawnCommand: (cmd) => {
          const proc = spawn(cmd[0], cmd.slice(1), { stdio: "ignore" })
          return {
            async wait() {
              return new Promise<void>((resolve, reject) => {
                proc.on("close", (code) => {
                  if (code === 0) resolve()
                  else reject(new Error(`Process exited with code ${code}`))
                })
              })
            },
            kill() {
              proc.kill("SIGINT")
            }
          }
        }
      })

      const meetingId = crypto.randomUUID()
      // Create an audio meeting shell. The recorder writes the real file to media/original.wav.
      const dummyPath = join(input.granaryHome, "tmp", "dummy.wav")
      await Bun.write(dummyPath, "")
      const meeting = await store.importMedia(dummyPath, { id: meetingId, title })

      input.stdout.write(`Recording ${title}...\n`)

      await provider.startRecording({
        meetingId,
        meetingPath: meeting.localPath,
        title,
      })

      // Normally we wait. In tests we just return.
      // await wait() 

      return { exitCode: 0 }
    },
    async memory(args) {
      if (args[1] === "search" && args[2]) {
        const dbPath = join(input.granaryHome, "memory.db")
        const db = new Database(dbPath)
        const memoryStore = new SqliteMemoryStore(db)
        
        // Quick load of meetings to map titles
        // We use raw SQLite if the user didn't hit import on this machine
        const titlesById = new Map<string, string>()
        try {
          const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
          const meetings = await store.listMeetings()
          for (const m of meetings) titlesById.set(m.id, m.title)
        } catch {}

        const results = await hybridMemorySearch(memoryStore, { query: args[2], limit: 10 })
        
        if (results.length === 0) {
          input.stdout.write("No results found.\n")
        } else {
          const stmt = db.prepare("SELECT title FROM meetings WHERE id = ?")
          for (const res of results) {
            // Also try fetching from SQLite directly if missing from FileStore
            let title = titlesById.get(res.meetingId)
            if (!title) {
              try {
                const rows = stmt.all(res.meetingId) as { title: string }[]
                if (rows.length > 0) title = rows[0]?.title
              } catch {}
            }
            
            title = title ?? res.meetingId
            input.stdout.write(`[${title}] (${res.kind})\n${res.content}\n\n`)
          }
        }
        return { exitCode: 0 }
      }
      return { exitCode: 1 }
    },
    async deleteMeeting(args) {
      const meetingId = args[1]
      if (!meetingId) {
        input.stdout.write("Usage: granary delete <meeting-id>\n")
        return { exitCode: 1 }
      }
      await deleteMeeting({ granaryHome: input.granaryHome, meetingId })
      input.stdout.write(`Deleted ${meetingId}\n`)
      return { exitCode: 0 }
    },
    async renameSpeaker(args) {
      const [, meetingId, speakerId, ...labelParts] = args
      const label = labelParts.join(" ").trim()
      if (!meetingId || !speakerId || !label) {
        input.stdout.write("Usage: granary rename-speaker <meeting-id> <speaker-id> <label>\n")
        return { exitCode: 1 }
      }

      const meetingRoot = join(input.granaryHome, "meetings", meetingId)
      try {
        await Bun.file(join(meetingRoot, "meeting.json")).json()
      } catch {
        input.stdout.write(`Meeting ${meetingId} not found.\n`)
        return { exitCode: 1 }
      }

      await renameSpeakerAcrossArtifacts({ meetingPath: meetingRoot, speakerId, label })
      input.stdout.write(`${speakerId} -> ${label}\n`)
      return { exitCode: 0 }
    },
    async config(args) {
      if (args[1] === "set" && args[2] && args[3] !== undefined) {
        const current = await loadGranaryConfig(input.granaryHome)
        const next = setConfigValue(current, args[2], args.slice(3).join(" "))
        await saveGranaryConfig(input.granaryHome, next)
        input.stdout.write(`Set ${args[2]}\n`)
        return { exitCode: 0 }
      }
      if (args[1] === "get" && args[2]) {
        const current = await loadGranaryConfig(input.granaryHome)
        const value = getConfigValue(current, args[2])
        input.stdout.write(`${value ?? ""}\n`)
        return { exitCode: 0 }
      }
      input.stdout.write("Usage: granary config set <key> <value> | granary config get <key>\n")
      return { exitCode: 1 }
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
        const entries = logText.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
        const progress = computeProcessingProgress(entries)
        input.stdout.write(`\n${formatProcessingProgress(progress)}\n`)
      } catch {
        input.stdout.write(`No processing log for ${meetingId}\n`)
        return { exitCode: 1 }
      }
      return { exitCode: 0 }
    },
    async chat(args) {
      const query = args.slice(2).join(" ")
      if (!query) {
        input.stdout.write("Please provide a query.\n")
        return { exitCode: 1 }
      }

      let prompt = ""
      let meetingChatPath: string | undefined

      if (args[1] === "--all") {
        const dbPath = join(input.granaryHome, "memory.db")
        const db = new Database(dbPath)
        const memoryStore = new SqliteMemoryStore(db)
        const results = await hybridMemorySearch(memoryStore, { query, limit: 15 })

        // Populate titles
        const stmt = db.prepare("SELECT title FROM meetings WHERE id = ?")
        for (const res of results) {
          try {
            const rows = stmt.all(res.meetingId) as { title: string }[]
            if (rows.length > 0) res.meetingId = rows[0]?.title ?? res.meetingId
          } catch {}
        }
        prompt = buildMemoryChatPrompt({ query, memory: results })
      } else {
        const meetingId = args[1]
        const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
        let meeting: Awaited<ReturnType<FileMeetingStore["loadMeeting"]>>
        try {
          meeting = await store.loadMeeting(meetingId)
        } catch {
          input.stdout.write(`Meeting ${meetingId} not found.\n`)
          return { exitCode: 1 }
        }

        let artifacts: Awaited<ReturnType<FileMeetingStore["loadMeetingArtifacts"]>>
        try {
          artifacts = await store.loadMeetingArtifacts(meetingId)
        } catch {
          input.stdout.write(`Meeting ${meeting.title} is not processed. Run: granary process ${meeting.id}\n`)
          return { exitCode: 1 }
        }

        prompt = buildMeetingChatPrompt({
          meeting,
          timeline: artifacts.timeline,
          notes: artifacts.notes,
          query
        })
        meetingChatPath = join(input.granaryHome, "meetings", meetingId, "chat.jsonl")
      }

      let provider = input.llmProvider
      if (!provider) {
        const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
        provider = extensionHost.registry.llmProviders.get(resolveProviderConfig(input.env).llmProviderId) ?? extensionHost.registry.llmProviders.get("demo")
      }

      if (!provider) {
        input.stdout.write("Error: No LLM provider configured.\n")
        return { exitCode: 1 }
      }

      input.stdout.write("Thinking...\n")
      try {
        const response = await provider.complete({ prompt })
        input.stdout.write(`\n${response.text}\n`)
        if (meetingChatPath) {
          await appendFile(meetingChatPath, `${JSON.stringify({ role: "user", content: query, timestamp: new Date().toISOString() })}\n`)
          await appendFile(meetingChatPath, `${JSON.stringify({ role: "assistant", content: response.text, timestamp: new Date().toISOString(), citations: [] })}\n`)
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        input.stdout.write(`Error: ${message}\n`)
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
    async openMedia(args) {
      const meetingId = args[1]
      if (!meetingId) {
        input.stdout.write("Usage: granary open-media <meeting-id> [--at 00:13:42]\n")
        return { exitCode: 1 }
      }
      const atArgIndex = args.indexOf("--at")
      const atMs = atArgIndex >= 0 ? parseTimestampArg(args[atArgIndex + 1]) : 0
      const meetingPath = join(input.granaryHome, "meetings", meetingId)
      const media = await detectMeetingMedia(meetingPath)
      const command = buildOpenMediaCommand({ meetingPath, media, atMs, platform: process.platform })
      input.stdout.write(`${command.join(" ")}\n`)
      if (input.runShellCommand) await input.runShellCommand(command)
      return { exitCode: 0 }
    },
    async importIcs(args) {
      const icsPath = args[1]
      if (!icsPath) {
        input.stdout.write("Usage: granary import-ics <file.ics> [media-path]\n")
        return { exitCode: 1 }
      }
      const metadata = parseIcsMeetingMetadata(await Bun.file(icsPath).text())
      const mediaPath = args[2]
      if (!mediaPath) {
        input.stdout.write(`${metadata.title}\nattendees: ${metadata.attendees.join(", ")}\n`)
        return { exitCode: 0 }
      }
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"), createFfprobeRunner())
      const meeting = await store.importMedia(mediaPath, { id: crypto.randomUUID(), title: metadata.title })
      input.stdout.write(`${meeting.id}\n`)
      return { exitCode: 0 }
    },
  })
}

function parseTimestampArg(value?: string): number {
  if (!value) return 0
  const parts = value.split(":").map(Number)
  if (parts.length === 3) return ((parts[0] * 60 + parts[1]) * 60 + parts[2]) * 1000
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000
  return Number(value) || 0
}
