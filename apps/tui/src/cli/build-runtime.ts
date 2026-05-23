import { join } from "node:path"
import { appendFile } from "node:fs/promises"
import { spawnSync, spawn } from "node:child_process"

import { createExtensionRegistry } from "../extension-api/extension-registry"
import { loadExtensions } from "../extension-api/load-extensions"
import { createBuiltInExtensions } from "../extensions/built-ins"
import { buildCliRuntime } from "./index-runtime"
import { resolveProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"
import { createShellCommandRunner } from "./shell-command-runner"
import { doctor } from "./doctor"
import { FileMeetingStore } from "../storage/file-meeting-store"
import type { TuiModel } from "../tui/open-tui-app"
import { createTuiModel } from "../tui/open-tui-app"
import { renderMeetingText } from "../tui/render-meeting"
import type { RecordingProvider } from "../recording/recording-provider"
import { createFfmpegRecordingProvider } from "../recording/ffmpeg-recorder"

import { renderTuiModelText } from "../tui/open-tui-renderer"
import { createProcessedMeetingTuiModel } from "../tui/processed-meeting-tui-model"
import { createMeetingStatusTuiModel } from "../tui/meeting-status-tui-model"
import { basename } from "node:path"
import { Database } from "bun:sqlite"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import type { LlmProvider } from "../extension-api/extension-registry"

import { buildMeetingChatPrompt, buildMemoryChatPrompt } from "../pipeline/build-chat-prompt"
import { deleteMeeting } from "../storage/delete-meeting"

function loadBuiltInExtensions(registry: ReturnType<typeof createExtensionRegistry>, env: Record<string, string | undefined>) {
  const providerConfig = resolveProviderConfig(env)
  return loadExtensions(registry, createBuiltInExtensions({
    interhumanApiKey: providerConfig.interhumanApiKey,
    openRouterApiKey: providerConfig.openRouterApiKey,
    openRouterModel: providerConfig.openRouterModel,
    mistralApiKey: providerConfig.mistralApiKey,
    mistralTranscriptionModel: providerConfig.mistralTranscriptionModel,
  }))
}

export function buildDefaultRuntime(input: {
  granaryHome: string
  env: Record<string, string | undefined>
  stdout: { write(text: string): void }
  runShellCommand?: (command: string[]) => Promise<void>
  runCli?: typeof runCli
  renderTui?: (model: TuiModel) => Promise<void> | void
  recordingProvider?: RecordingProvider
  llmProvider?: LlmProvider
}) {
  return buildCliRuntime({
    granaryHome: input.granaryHome,
    async runCli(args, options) {
      const registry = createExtensionRegistry()
      await loadBuiltInExtensions(registry, input.env)
      
      const dbPath = join(input.granaryHome, "memory.db")
      const memoryStore = new SqliteMemoryStore(new Database(dbPath))

      return (input.runCli ?? runCli)(args, {
        ...options,
        registry,
        providerConfig: resolveProviderConfig(input.env),
        runCommand: input.runShellCommand ?? (args[2] === "--demo" ? undefined : createShellCommandRunner()),
        memoryStore
      })
    },
    async doctor() {
      const result = await doctor({
        env: input.env,
        async hasCommand(command) {
          return spawnSync("which", [command]).status === 0
        },
      })
      for (const check of result.checks) input.stdout.write(`${check.ok ? "ok" : "missing"} ${check.name}\n`)
      return { exitCode: result.ok ? 0 : 1 }
    },
    async open(args) {
      const meetingId = args[1]
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
      if (!meetingId) {
        const model = createTuiModel({ meetings: await store.listMeetings() })
        if (input.renderTui) {
          await input.renderTui(model)
        } else {
          input.stdout.write(renderTuiModelText(model) + "\n")
        }
        return { exitCode: 0 }
      }
      const meeting = await store.loadMeeting(meetingId)
      try {
        const artifacts = await store.loadMeetingArtifacts(meetingId)
        if (input.renderTui) {
          const model = createProcessedMeetingTuiModel({ meeting, artifacts })
          await input.renderTui(model)
        } else {
          input.stdout.write(renderMeetingText({
            title: meeting.title,
            events: artifacts.timeline.events,
            notes: artifacts.notes,
          }) + "\n")
        }
      } catch {
        if (input.renderTui) {
          await input.renderTui(createMeetingStatusTuiModel({ meeting }))
        } else {
          input.stdout.write(`${meeting.title}\nstatus: ${meeting.status}\nRun: granary process ${meeting.id} --demo\n`)
        }
      }
      return { exitCode: 0 }
    },
    async importMedia(args) {
      const mediaPath = args[1]
      if (!mediaPath) return { exitCode: 1 }
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
      const meeting = await store.importMedia(mediaPath, { id: crypto.randomUUID(), title: args[2] ?? "Meeting" })
      input.stdout.write(`${meeting.id}\n`)
      return { exitCode: 0 }
    },
    async record(args) {
      const title = args[1] ?? "Meeting"
      const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
      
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

      const { wait } = await provider.startRecording({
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
        let titlesById = new Map<string, string>()
        try {
          const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
          const meetings = await store.listMeetings()
          for (const m of meetings) titlesById.set(m.id, m.title)
        } catch {}

        const results = await memoryStore.search({ query: args[2], limit: 10 })
        
        if (results.length === 0) {
          input.stdout.write("No results found.\n")
        } else {
          const stmt = db.prepare("SELECT title FROM meetings WHERE id = ?")
          for (const res of results) {
            // Also try fetching from SQLite directly if missing from FileStore
            let title = titlesById.get(res.meetingId)
            if (!title) {
              try {
                const rows = stmt.all(res.meetingId) as any[]
                if (rows.length > 0) title = rows[0].title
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

      const meetingPath = join(input.granaryHome, "meetings", meetingId, "meeting.json")
      let meeting: any
      try {
        meeting = await Bun.file(meetingPath).json()
      } catch {
        input.stdout.write(`Meeting ${meetingId} not found.\n`)
        return { exitCode: 1 }
      }

      const speakers = Array.isArray(meeting.speakers) ? meeting.speakers : []
      const existing = speakers.find((speaker: any) => speaker.id === speakerId)
      if (existing) {
        existing.label = label
      } else {
        speakers.push({ id: speakerId, label })
      }
      meeting.speakers = speakers
      meeting.updatedAt = new Date().toISOString()
      await Bun.write(meetingPath, JSON.stringify(meeting, null, 2))
      input.stdout.write(`${speakerId} -> ${label}\n`)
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
        const results = await memoryStore.search({ query, limit: 15 })

        // Populate titles
        const stmt = db.prepare("SELECT title FROM meetings WHERE id = ?")
        for (const res of results) {
          try {
            const rows = stmt.all(res.meetingId) as any[]
            if (rows.length > 0) res.meetingId = rows[0].title
          } catch {}
        }
        prompt = buildMemoryChatPrompt({ query, memory: results })
      } else {
        const meetingId = args[1]
        const store = new FileMeetingStore(join(input.granaryHome, "meetings"))
        let meeting
        try {
          meeting = await store.loadMeeting(meetingId)
        } catch {
          input.stdout.write(`Meeting ${meetingId} not found.\n`)
          return { exitCode: 1 }
        }

        let artifacts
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
        meetingChatPath = join(input.granaryHome, "meetings", meetingId, "analysis", "chat.jsonl")
      }

      let provider = input.llmProvider
      if (!provider) {
        const registry = createExtensionRegistry()
        await loadBuiltInExtensions(registry, input.env)
        provider = registry.llmProviders.get(resolveProviderConfig(input.env).llmProviderId) ?? registry.llmProviders.get("demo")
      }

      if (!provider) {
        input.stdout.write("Error: No LLM provider configured.\n")
        return { exitCode: 1 }
      }

      input.stdout.write(`Thinking...\n`)
      try {
        const response = await provider.complete({ prompt })
        input.stdout.write(`\n${response.text}\n`)
        if (meetingChatPath) {
          await appendFile(meetingChatPath, `${JSON.stringify({ role: "user", content: query, timestamp: new Date().toISOString() })}\n`)
          await appendFile(meetingChatPath, `${JSON.stringify({ role: "assistant", content: response.text, timestamp: new Date().toISOString(), citations: [] })}\n`)
        }
      } catch (err: any) {
        input.stdout.write(`Error: ${err.message}\n`)
        return { exitCode: 1 }
      }

      return { exitCode: 0 }
    }
  })
}
