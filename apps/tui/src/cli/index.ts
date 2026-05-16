#!/usr/bin/env bun

import { existsSync } from "node:fs"
import { join } from "node:path"
import { homedir } from "node:os"
import { spawnSync } from "node:child_process"

import { doctor } from "./doctor"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { renderMeetingText } from "../tui/render-meeting"

const command = process.argv[2]

if (command === "doctor") {
  const result = await doctor({
    env: process.env,
    async hasCommand(command) {
      return spawnSync("which", [command]).status === 0
    },
  })
  for (const check of result.checks) console.log(`${check.ok ? "ok" : "missing"} ${check.name}`)
  process.exit(result.ok ? 0 : 1)
}

if (command === "import") {
  const mediaPath = process.argv[3]
  if (!mediaPath) throw new Error("usage: granary import <media-path> [title]")
  const title = process.argv[4] ?? mediaPath.split("/").pop() ?? "Meeting"
  const store = new FileMeetingStore(defaultMeetingsPath())
  const meeting = await store.importMedia(mediaPath, { id: crypto.randomUUID(), title })
  console.log(meeting.id)
  process.exit(0)
}

if (command === "open") {
  console.log(renderMeetingText({ title: "Granary", transcriptRows: [], socialSignals: [] }))
  process.exit(0)
}

console.log("usage: granary <doctor|import|open>")
process.exit(1)

function defaultMeetingsPath(): string {
  const override = process.env.GRANARY_HOME
  return join(override ?? join(homedir(), ".granary"), "meetings")
}
