import { Database } from "bun:sqlite"
import { spawnSync } from "node:child_process"
import { join } from "node:path"

import { loadGranaryConfig } from "../config/granary-config"
import { exportMeetingAsJson, exportMeetingAsMarkdown } from "../export/export-meeting"
import { loadExtensionHost } from "../extension-api/load-extension-host"
import { hybridMemorySearch } from "../memory/hybrid-search"
import { reindexMeetingMemory } from "../memory/reindex-meeting-memory"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { computeProcessingProgress, formatProcessingProgress } from "../pipeline/processing-progress"
import { deleteMeeting } from "../storage/delete-meeting"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { renameSpeakerAcrossArtifacts } from "../storage/rename-speaker-artifacts"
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
import { formatMemorySearchLines } from "./format-memory-search"
import { type CmdCtx, runConfig, runImportIcs, runMeet, runOpenMedia } from "./granary-extended-commands"
import { buildCliRuntime } from "./index-runtime"
import { parseProcessArgs } from "./parse-process-args"
import { resolveProviderConfig } from "./provider-config"
import { runCli } from "./run-cli"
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
  // cmdCtx always provides a shell runner because it's used for production-only
  // commands (meet, config, importIcs, openMedia). The runCli handler below has
  // additional logic to skip the shell runner in --demo mode.
  const cmdCtx = (): CmdCtx => ({
    granaryHome: input.granaryHome,
    env: input.env,
    stdout: input.stdout,
    runShellCommand: input.runShellCommand ?? createShellCommandRunner(),
    runCli: input.runCli ?? runCli,
  })

  return buildCliRuntime({
    granaryHome: input.granaryHome,
    help: async () => {
      input.stdout.write(`${topLevelHelpText()}\n`)
      return { exitCode: 0 }
    },
    async runCli(args, options) {
      let parsed: ReturnType<typeof parseProcessArgs>
      try {
        parsed = parseProcessArgs(args)
      } catch (error) {
        input.stdout.write(`${error instanceof Error ? error.message : String(error)}\n`)
        return { exitCode: 1 }
      }
      const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
      const config = await loadGranaryConfig(input.granaryHome)
      return (input.runCli ?? runCli)(args, {
        ...options,
        registry: extensionHost.registry,
        extensionHost,
        providerConfig: resolveProviderConfig(input.env, config),
        // --demo mode intentionally disables the shell runner (runCommand is undefined)
        runCommand: input.runShellCommand ?? (parsed?.demo ? undefined : createShellCommandRunner()),
        memoryStore: new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db"))),
      })
    },
    handlers: {
      status: () => runStatusCommand({ granaryHome: input.granaryHome, stdout: input.stdout }),
      version: async () => {
        input.stdout.write(`granary ${GRANARY_VERSION}\n`)
        return { exitCode: 0 }
      },
      daemon: (args) => runDaemonCommand({ granaryHome: input.granaryHome, env: input.env, args, stdout: input.stdout }),
      skip: (args) => runSkipCommand({ granaryHome: input.granaryHome, args, stdout: input.stdout }),
      snooze: (args) => runSnoozeCommand({ granaryHome: input.granaryHome, args, stdout: input.stdout }),
      stop: () => runStopCommand({ granaryHome: input.granaryHome, stdout: input.stdout }),
      doctor: async () => {
        const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
        const granaryConfig = await loadGranaryConfig(input.granaryHome)
        const result = await doctor({
          env: input.env,
          registry: extensionHost.registry,
          granaryConfig,
          async hasCommand(command) {
            return spawnSync("which", [command]).status === 0
          },
        })
        for (const check of result.checks) {
          const label = buildDoctorCheckLabel(check)
          input.stdout.write(`${label}\n`)
        }
        return { exitCode: result.ok ? 0 : 1 }
      },
      importMedia: async (args) => {
        const mediaPath = args[1]
        if (!mediaPath) return { exitCode: 1 }
        const extensionHost = await loadExtensionHost(input.env, input.granaryHome)
        const meeting = await store().importMedia(mediaPath, { id: crypto.randomUUID(), title: args[2] ?? "Meeting" })
        await extensionHost.emit({ name: "meeting.imported", meeting, meetingPath: meeting.localPath })
        input.stdout.write(`${meeting.id}\n`)
        return { exitCode: 0 }
      },
      listMeetings: async () => {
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
      memory: async (args) => {
        const subcommand = args[1]
        if (subcommand === "reindex") {
          const meetingId = args[2]
          if (!meetingId) {
            input.stdout.write("Usage: granary memory reindex <meeting-id>\n")
            return { exitCode: 1 }
          }
          const memoryStore = new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db")))
          const result = await reindexMeetingMemory({
            meetingPath: join(input.granaryHome, "meetings", meetingId),
            memoryStore,
          })
          if (!result.reindexed) {
            input.stdout.write(`Nothing to reindex for ${meetingId}.\n`)
            return { exitCode: 1 }
          }
          input.stdout.write(`Re-indexed memory for ${meetingId} (${result.documentCount} documents)\n`)
          return { exitCode: 0 }
        }
        if (subcommand !== "search" || !args[2]) {
          input.stdout.write("Usage: granary memory search <query>\n       granary memory reindex <meeting-id>\n")
          return { exitCode: 1 }
        }
        const memoryStore = new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db")))
        const results = await hybridMemorySearch(memoryStore, { query: args.slice(2).join(" "), limit: 10 })
        if (results.length === 0) {
          input.stdout.write("No results found.\n")
          return { exitCode: 0 }
        }
        for (const line of await formatMemorySearchLines(results)) {
          input.stdout.write(`${line}\n`)
        }
        return { exitCode: 0 }
      },
      logs: async (args) => {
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
      exportMeeting: async (args) => {
        const meetingId = args[1]
        const outputPath = args[2]
        if (!meetingId || !outputPath) {
          input.stdout.write("Usage: granary export <meeting-id> <output> [--format obsidian|notion|json|plain]\n")
          return { exitCode: 1 }
        }

        let format = "plain"
        for (let index = 3; index < args.length; index++) {
          if (args[index] === "--format" && args[index + 1]) {
            format = args[index + 1]
            index++
          }
        }

        const meetingPath = join(input.granaryHome, "meetings", meetingId)
        try {
          if (format === "json") {
            const notes = await exportMeetingAsJson(meetingPath)
            await Bun.write(outputPath, JSON.stringify(notes, null, 2))
          } else if (format === "obsidian" || format === "notion" || format === "plain") {
            const markdown = await exportMeetingAsMarkdown(meetingPath, format)
            await Bun.write(outputPath, markdown)
          } else {
            input.stdout.write(`Unknown export format: ${format}\n`)
            return { exitCode: 1 }
          }
        } catch (error) {
          input.stdout.write(`${error instanceof Error ? error.message : String(error)}\n`)
          return { exitCode: 1 }
        }

        input.stdout.write(`Exported ${outputPath}\n`)
        return { exitCode: 0 }
      },
      deleteMeeting: async (args) => {
        const meetingId = args[1]
        if (!meetingId) return { exitCode: 1 }
        await deleteMeeting({ granaryHome: input.granaryHome, meetingId })
        input.stdout.write(`Deleted ${meetingId}\n`)
        return { exitCode: 0 }
      },
      renameSpeaker: async (args) => {
        const [, meetingId, speakerId, ...labelParts] = args
        const label = labelParts.join(" ").trim()
        if (!meetingId || !speakerId || !label) return { exitCode: 1 }
        const meetingPath = join(input.granaryHome, "meetings", meetingId)
        await renameSpeakerAcrossArtifacts({ meetingPath, speakerId, label })
        const reindex = await reindexMeetingMemory({
          meetingPath,
          memoryStore: new SqliteMemoryStore(new Database(join(input.granaryHome, "memory.db"))),
        })
        input.stdout.write(`${speakerId} -> ${label}\n`)
        if (reindex.reindexed) {
          input.stdout.write(`Re-indexed memory for ${meetingId}\n`)
        }
        return { exitCode: 0 }
      },
      meet: (args) => runMeet(cmdCtx(), args),
      record: (args) => runDaemonRecordCommand({ granaryHome: input.granaryHome, args, stdout: input.stdout }),
      config: (args) => runConfig(cmdCtx(), args),
      importIcs: (args) => runImportIcs(cmdCtx(), args),
      openMedia: (args) => runOpenMedia(cmdCtx(), args),
    },
  })
}

function buildDoctorCheckLabel(check: { name: string; ok: boolean; required?: boolean }): string {
  let prefix: string
  if (check.ok) prefix = "ok"
  else if (check.required === false) prefix = "warn"
  else prefix = "missing"

  return `${prefix} ${check.name}`
}

function topLevelHelpText(): string {
  return [
    "Granary — local-first meeting intelligence",
    "",
    "Usage:",
    "  granary                    Show daemon status",
    "  granary --help             Show this help",
    "",
    "Core commands:",
    "  status                     Daemon + recording status",
    "  daemon run|install|uninstall|stop",
    "  record [title]             Start ad hoc recording via daemon",
    "  stop                       Stop active recording",
    "  skip <event-id>            Skip calendar event",
    "  snooze <event-id> [mins]   Snooze calendar event",
    "",
    "Library:",
    "  import <path> [title]      Import media",
    "  process <id> [--demo] [--dry-run] [--from scratch|transcript|notes]",
    "  list                       List meetings",
    "  delete <id>                Delete meeting",
    "  export <id> <output> [--format obsidian|notion|json|plain]",
    "  logs <id>                  Show processing log",
    "",
    "Memory:",
    "  memory search <query>      Search indexed memory",
    "  memory reindex <id>        Re-index memory for one meeting",
    "",
    "Other:",
    "  doctor                     Check dependencies/providers",
    "  version                    Print version",
    "  config get|set ...         Read/write config",
    "  meet ...                   Meet capture helpers",
    "  import-ics ...             Import calendar event",
    "  open-media ...             Open meeting media",
  ].join("\n")
}
