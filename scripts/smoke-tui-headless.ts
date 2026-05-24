#!/usr/bin/env bun
import { createTestRenderer } from "@opentui/core/testing"
/**
 * Headless TUI smoke for CI and release binaries (no real TTY required).
 */
import { runChatOpenTui } from "../src/tui/chat-opentui"

async function testRenderer(opts: Parameters<typeof createTestRenderer>[0]) {
  return (await createTestRenderer({ ...opts, testing: true })).renderer
}

let submitted = false

const code = await runChatOpenTui({
  granaryHome: process.env.GRANARY_HOME ?? "/tmp/granary-smoke",
  initialScope: "all",
  listMeetings: async () => [{ id: "m1", title: "Smoke" }],
  onSubmit: async () => {
    submitted = true
    return { role: "assistant", content: "smoke ok" }
  },
  createRenderer: testRenderer,
  onTestDrive: async (drive) => {
    await drive.submitText("smoke ping")
    if (!drive.getHistory().some((line) => line.content.includes("smoke ok"))) {
      throw new Error("assistant reply missing from chat history")
    }
    drive.destroy()
  },
})

if (code !== 0 || !submitted) {
  console.error("smoke:tui failed")
  process.exit(1)
}

console.log("smoke:tui OK")
