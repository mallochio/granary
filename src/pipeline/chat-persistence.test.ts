import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { chatWithMeeting } from "./chat-persistence"

describe("chat persistence", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("persists chat messages to chat.jsonl", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-chat-persistence-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({
      id: "m1",
      title: "Planning",
      status: "processed",
      sourceMediaPath: "source.mp4",
      localPath: meetingPath,
      createdAt: "now",
      updatedAt: "now",
      speakers: [],
    }))

    // Create minimal transcript and timeline for context
    await Bun.write(join(meetingPath, "analysis", "transcript.normalized.json"), JSON.stringify({
      speakers: [{ id: "speaker_a", label: "Alice", source: "diarization" }],
      segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 3000, text: "We need to decide the launch window." }],
    }))
    await Bun.write(join(meetingPath, "analysis", "timeline.json"), JSON.stringify([
      { id: "e1", type: "speech", startMs: 1000, endMs: 3000, transcriptSegmentId: "t1", speakerId: "speaker_a" },
    ]))

    const llmProvider = {
      async complete(_prompt: string) {
        return { text: "The team discussed the launch window at 00:01." }
      },
    }

    const answer = await chatWithMeeting({
      meetingPath,
      question: "What was discussed?",
      llmProvider,
    })

    expect(answer).toContain("launch window")

    const chatPath = join(meetingPath, "chat.jsonl")
    const chatContent = await Bun.file(chatPath).text()
    const chatEntries = chatContent.trim().split("\n").map(line => JSON.parse(line))

    expect(chatEntries.length).toBe(2)
    expect(chatEntries[0].role).toBe("user")
    expect(chatEntries[0].content).toBe("What was discussed?")
    expect(chatEntries[1].role).toBe("assistant")
    expect(chatEntries[1].content).toContain("launch window")
  })
})
