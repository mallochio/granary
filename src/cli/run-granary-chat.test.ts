import { Database } from "bun:sqlite"
import { describe, expect, test } from "bun:test"
import { mkdir, mkdtemp } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { LlmProvider } from "../extension-api/extension-registry"
import { SqliteMemoryStore } from "../memory/sqlite-memory-store"
import { FileMeetingStore } from "../storage/file-meeting-store"
import { formatChatSources, runChat } from "./run-granary-chat"

const demoLlm: LlmProvider = {
  async complete() {
    return { text: "Demo answer from corpus." }
  },
}

describe("formatChatSources", () => {
  test("truncates long snippets and limits count", () => {
    const sources = formatChatSources([
      {
        id: "1",
        meetingId: "m1",
        kind: "transcript_segment",
        content: "x".repeat(100),
        metadata: { meetingTitle: "Planning" },
        score: 1,
        source: "hybrid",
      },
      {
        id: "2",
        meetingId: "m2",
        kind: "note_section",
        content: "short",
        metadata: {},
        score: 0.5,
        source: "hybrid",
      },
    ])
    expect(sources).toHaveLength(2)
    expect(sources[0]?.meetingTitle).toBe("Planning")
    expect(sources[0]?.snippet.length).toBeLessThanOrEqual(80)
    expect(sources[1]?.meetingTitle).toBe("m2")
  })
})

describe("runChat", () => {
  test("all scope uses memory and returns sources", async () => {
    const granaryHome = await mkdtemp(join(tmpdir(), "granary-chat-all-"))
    const db = new Database(join(granaryHome, "memory.db"))
    const memoryStore = new SqliteMemoryStore(db)
    await memoryStore.upsertMeeting({ id: "roadmap", title: "Q3 Roadmap", status: "processed" })
    await memoryStore.upsertDocuments([
      {
        id: "r1",
        meetingId: "roadmap",
        kind: "transcript_segment",
        content: "We delayed the Q3 roadmap launch",
        startMs: 754_000,
        speakerId: "alice",
        metadata: { meetingTitle: "Q3 Roadmap" },
      },
    ])

    const store = new FileMeetingStore(join(granaryHome, "meetings"))
    const result = await runChat({
      granaryHome,
      store,
      llm: demoLlm,
      scope: "all",
      query: "roadmap delay",
    })

    expect(result.text.length).toBeGreaterThan(0)
    expect(result.sources?.length).toBeGreaterThan(0)
    expect(result.sources?.[0]?.meetingTitle).toBe("Q3 Roadmap")
  })

  test("passes configured system prompt and conversation history to the LLM", async () => {
    const granaryHome = await mkdtemp(join(tmpdir(), "granary-chat-settings-"))
    await Bun.write(join(granaryHome, "config.json"), JSON.stringify({ llm: { systemPrompt: "Answer like a terse chief of staff." } }))
    const db = new Database(join(granaryHome, "memory.db"))
    const memoryStore = new SqliteMemoryStore(db)
    await memoryStore.upsertMeeting({ id: "roadmap", title: "Q3 Roadmap", status: "processed" })
    await memoryStore.upsertDocuments([{ id: "r1", meetingId: "roadmap", kind: "note_section", content: "Budget was approved", metadata: { meetingTitle: "Q3 Roadmap" } }])

    let seen: { prompt?: string; system?: string } = {}
    const store = new FileMeetingStore(join(granaryHome, "meetings"))
    await runChat({
      granaryHome,
      store,
      llm: { async complete(input) { seen = input; return { text: "ok" } } },
      scope: "all",
      query: "What did I ask before?",
      history: [{ role: "user", content: "Was the budget approved?" }, { role: "assistant", content: "Yes." }],
    })

    expect(seen.system).toBe("Answer like a terse chief of staff.")
    expect(seen.prompt).toContain("[MM:SS]")
    expect(seen.prompt).toContain("User: Was the budget approved?")
    expect(seen.prompt).toContain("Granary: Yes.")
  })

  test("all scope prompt includes timestamped transcript snippets from memory", async () => {
    const granaryHome = await mkdtemp(join(tmpdir(), "granary-chat-timestamps-"))
    const db = new Database(join(granaryHome, "memory.db"))
    const memoryStore = new SqliteMemoryStore(db)
    await memoryStore.upsertMeeting({ id: "roadmap", title: "Q3 Roadmap", status: "processed" })
    await memoryStore.upsertDocuments([
      {
        id: "r1",
        meetingId: "roadmap",
        kind: "transcript_segment",
        content: "We delayed the Q3 roadmap launch",
        startMs: 754_000,
        speakerId: "alice",
        metadata: { meetingTitle: "Q3 Roadmap" },
      },
    ])

    let seenPrompt = ""
    const store = new FileMeetingStore(join(granaryHome, "meetings"))
    await runChat({
      granaryHome,
      store,
      llm: { async complete(input) { seenPrompt = input.prompt; return { text: "ok" } } },
      scope: "all",
      query: "What was delayed?",
    })

    expect(seenPrompt).toContain("[MM:SS]")
    expect(seenPrompt).toContain("[12:34] alice: We delayed the Q3 roadmap launch")
  })

  test("meeting scope writes chat.jsonl", async () => {
    const granaryHome = await mkdtemp(join(tmpdir(), "granary-chat-meet-"))
    const meetingId = "m1"
    const meetingPath = join(granaryHome, "meetings", meetingId)
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(
      join(meetingPath, "meeting.json"),
      JSON.stringify({
        id: meetingId,
        title: "Sync",
        status: "processed",
        sourceMediaPath: "media/original.mp4",
        localPath: meetingPath,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        speakers: [],
        media: { originalPath: "media/original.mp4", audioPath: "media/audio.wav" },
      }),
    )
    await Bun.write(
      join(meetingPath, "analysis", "timeline.json"),
      JSON.stringify({ events: [{ type: "transcript", id: "t1", startMs: 0, endMs: 1000, text: "Hello", speakerId: "s1" }] }),
    )
    await Bun.write(join(meetingPath, "analysis", "notes.md"), "# Notes\nHello")
    await Bun.write(
      join(meetingPath, "analysis", "social.normalized.json"),
      JSON.stringify({ signals: [] }),
    )

    const store = new FileMeetingStore(join(granaryHome, "meetings"))
    let seenPrompt = ""
    const result = await runChat({
      granaryHome,
      store,
      llm: {
        async complete(input) {
          seenPrompt = input.prompt
          return { text: "Demo answer from corpus." }
        },
      },
      scope: "meeting",
      meetingId,
      query: "What was said?",
    })

    expect(result.text.length).toBeGreaterThan(0)
    expect(result.sources).toBeUndefined()
    expect(seenPrompt).toContain("[MM:SS]")
    expect(seenPrompt).toContain("[00:00] s1: Hello")
    const chatLog = await Bun.file(join(meetingPath, "chat.jsonl")).text()
    expect(chatLog).toContain("What was said?")
  })
})
