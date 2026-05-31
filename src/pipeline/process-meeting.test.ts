import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { MeetingTimelineEvent } from "../domain/timeline"
import type { MemoryDocument } from "../memory/memory-store"
import { processMeeting } from "./process-meeting"

describe("processMeeting", () => {
  let tempDir = ""
  afterEach(async () => { if (tempDir) await rm(tempDir, { recursive: true, force: true }) })

  test("writes transcript social timeline and notes artifacts using injected providers", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-process-"))
    const meetingPath = join(tempDir, "m1")
    await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", localPath: meetingPath, speakers: [] }))

    let storedDocs: MemoryDocument[] = []

    await processMeeting({
      meetingPath,
      runCommand: async () => {},
      transcriptionProvider: { async transcribe() { return { speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 4000, text: "Hello" }] } } },
      socialAnalysisProvider: { async analyzeClip() { return { signals: [{ id: "s1", signal: "engagement", meetingStartMs: 1000, meetingEndMs: 2000, attribution: { type: "single_speaker_clip", speakerId: "speaker_a", confidence: 1 } }] } } },
      llmProvider: { async complete() { return { text: "# Summary\nSummary [00:01]" } } },
      memoryStore: {
        async upsertMeeting() {},
        async upsertDocuments(docs) { storedDocs = docs },
        async search() { return [] }
      }
    })

    expect(await Bun.file(join(meetingPath, "analysis", "timeline.json")).exists()).toBe(true)
    expect(await Bun.file(join(meetingPath, "analysis", "notes.md")).text()).toBe("# Summary\nSummary [00:01]")
    const structuredNotes = await Bun.file(join(meetingPath, "analysis", "notes.structured.json")).json()
    expect(structuredNotes.sections[0].kind).toBe("summary")
    const timeline = await Bun.file(join(meetingPath, "analysis", "timeline.json")).json()
    expect(timeline.events.some((event: MeetingTimelineEvent) => event.type === "note" && event.section === "summary")).toBe(true)
    expect(storedDocs.length).toBeGreaterThan(0)
    expect(storedDocs[0].kind).toBe("transcript_segment")
  })

  test("passes configured notes system prompt to the analysis model", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "granary-process-notes-system-"))
    const meetingPath = join(tempDir, "m1")
    let seenSystem: string | undefined
    try {
      await mkdir(join(meetingPath, "media"), { recursive: true })
      await Bun.write(join(meetingPath, "media", "original.mp4"), "video")
      await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: "Planning", status: "imported", sourceMediaPath: "source.mp4", localPath: meetingPath, createdAt: "now", updatedAt: "now", speakers: [] }))

      await processMeeting({
        meetingPath,
        notesSystemPrompt: "Analyze like Granary.",
        runCommand: async () => {},
        transcriptionProvider: {
          async transcribe() {
            return { speakers: [{ id: "speaker_a", label: "Speaker A", source: "diarization" }], segments: [{ id: "t1", speakerId: "speaker_a", startMs: 1000, endMs: 5000, text: "Hello" }] }
          },
        },
        socialAnalysisProvider: { async analyzeClip() { return { signals: [] } } },
        llmProvider: {
          async complete(input) {
            seenSystem = input.system
            return { text: "# Summary\nDone" }
          },
        },
      })

      expect(seenSystem).toBe("Analyze like Granary.")
    } finally {
      await rm(tempDir, { recursive: true, force: true })
    }
  })
})
