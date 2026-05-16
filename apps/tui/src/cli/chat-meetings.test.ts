import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm, mkdir } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { Database } from "bun:sqlite"

import { buildDefaultRuntime } from "./build-runtime"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"

describe("chat command", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("queries LLM with memory retrieval context across all meetings", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-chat-"))
    await mkdir(join(tempDir, "meetings"))
    
    // Seed DB
    const dbPath = join(tempDir, "memory.db")
    const store = new SqliteMemoryStore(new Database(dbPath))
    await store.upsertMeeting({ id: "m1", title: "Quarterly Planning", status: "processed" })
    await store.upsertDocuments([{
      id: "d1", meetingId: "m1", kind: "decision", content: "We will ship the new dashboard.", metadata: {}
    }])

    let output = ""
    let promptCaptured = ""

    // We intercept the extension registry wiring to mock the LLM provider inline
    // A faster way is to use env var demo providers, but let's just assert on the process mock if needed
    // Actually, 'granary chat' needs an LLM provider. Let's wire a simple manual override for testing.
    const runtime = buildDefaultRuntime({ 
      granaryHome: tempDir, 
      env: {}, 
      stdout: { write(text) { output += text } },
      runCli: async () => ({ exitCode: 0 }), // Mock process calls
      renderTui: undefined, // default to raw text
      llmProvider: {
        async complete({ prompt }) {
          promptCaptured = prompt
          return { text: "Yes, we will build the dashboard." }
        }
      }
    })

    const result = await runtime.run(["chat", "--all", "dashboard decisions?"])

    expect(result.exitCode).toBe(0)
    expect(output).toContain("Yes, we will build the dashboard.")
    expect(promptCaptured).toContain("You are Granary")
    expect(promptCaptured).toContain("Quarterly Planning")
    expect(promptCaptured).toContain("dashboard decisions?")
  })

  test("queries LLM with specific meeting timeline context", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-chat-"))
    const meetingsPath = join(tempDir, "meetings")
    await mkdir(meetingsPath)

    const m1Path = join(meetingsPath, "m1")
    await mkdir(join(m1Path, "analysis"), { recursive: true })
    await Bun.write(join(m1Path, "meeting.json"), JSON.stringify({ id: "m1", title: "Specific Meeting", status: "processed" }))
    await Bun.write(join(m1Path, "analysis", "timeline.json"), JSON.stringify({
      meetingId: "m1",
      events: [
        { id: "t1", type: "transcript", speakerId: "A", startMs: 12000, endMs: 15000, text: "I think we should do X." }
      ]
    }))
    await Bun.write(join(m1Path, "analysis", "social.normalized.json"), JSON.stringify({ signals: [] }))
    await Bun.write(join(m1Path, "analysis", "notes.md"), "# Specific Notes")

    let promptCaptured = ""
    const runtime = buildDefaultRuntime({ 
      granaryHome: tempDir, 
      env: {}, 
      stdout: { write() {} },
      llmProvider: {
        async complete({ prompt }) {
          promptCaptured = prompt
          return { text: "Yes." }
        }
      }
    })

    const result = await runtime.run(["chat", "m1", "what did we do?"])

    expect(result.exitCode).toBe(0)
    expect(promptCaptured).toContain("Specific Meeting")
    expect(promptCaptured).toContain("00:12")
    expect(promptCaptured).toContain("I think we should do X")
    expect(promptCaptured).toContain("cite timestamps")
    expect(promptCaptured).toContain("# Specific Notes")
    const chatLog = await Bun.file(join(m1Path, "analysis", "chat.jsonl")).text()
    expect(chatLog).toContain("what did we do?")
    expect(chatLog).toContain("Yes.")
  })
})
