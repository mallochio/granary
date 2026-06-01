import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import type { GeneratedNotes } from "../domain/notes"
import { exportMeetingAsJson, exportMeetingAsMarkdown } from "./export-meeting"

const sampleStructuredNotes: GeneratedNotes = {
  markdown: "# Summary\nAligned on launch [00:12].\n\n# Decisions\nShip dashboard [01:05].",
  sections: [
    {
      kind: "summary",
      title: "Summary",
      content: "Aligned on launch [00:12].",
      citations: ["00:12"],
    },
    {
      kind: "decisions",
      title: "Decisions",
      content: "Ship dashboard [01:05].",
      citations: ["01:05"],
    },
  ],
}

describe("exportMeetingAsJson", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
  })

  test("reads notes.structured.json", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-export-json-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(join(meetingPath, "analysis", "notes.structured.json"), JSON.stringify(sampleStructuredNotes))

    const notes = await exportMeetingAsJson(meetingPath)
    expect(notes.sections.map((section) => section.kind)).toEqual(["summary", "decisions"])
  })

  test("throws when structured notes are missing", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-export-json-missing-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(meetingPath, { recursive: true })

    await expect(exportMeetingAsJson(meetingPath)).rejects.toThrow("Missing structured notes")
  })
})

describe("exportMeetingAsMarkdown", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
  })

  async function writeMeeting(input: {
    title?: string
    structured?: GeneratedNotes
    notesMd?: string
  }) {
    tempDir = await mkdtemp(join(tmpdir(), "granary-export-md-"))
    const meetingPath = join(tempDir, "m1")
    await mkdir(join(meetingPath, "analysis"), { recursive: true })
    await Bun.write(join(meetingPath, "meeting.json"), JSON.stringify({ id: "m1", title: input.title ?? "Sync" }))
    if (input.structured) {
      await Bun.write(join(meetingPath, "analysis", "notes.structured.json"), JSON.stringify(input.structured))
    }
    if (input.notesMd !== undefined) {
      await Bun.write(join(meetingPath, "analysis", "notes.md"), input.notesMd)
    }
    return meetingPath
  }

  test("plain format renders structured sections", async () => {
    const meetingPath = await writeMeeting({ structured: sampleStructuredNotes })
    const markdown = await exportMeetingAsMarkdown(meetingPath, "plain")
    expect(markdown).toContain("# Sync")
    expect(markdown).toContain("## Summary")
    expect(markdown).toContain("Aligned on launch [00:12].")
    expect(markdown).toContain("## Decisions")
  })

  test("obsidian format adds frontmatter and wikilinks", async () => {
    const meetingPath = await writeMeeting({ structured: sampleStructuredNotes })
    const markdown = await exportMeetingAsMarkdown(meetingPath, "obsidian")
    expect(markdown).toContain("---")
    expect(markdown).toContain("tags:")
    expect(markdown).toContain("#granary/meeting")
    expect(markdown).toContain("[[granary/00:12|00:12]]")
  })

  test("notion format uses callouts with section icons", async () => {
    const meetingPath = await writeMeeting({ structured: sampleStructuredNotes })
    const markdown = await exportMeetingAsMarkdown(meetingPath, "notion")
    expect(markdown).toContain("> 💡 **Summary**")
    expect(markdown).toContain("> ✅ **Decisions**")
    expect(markdown).toContain("> Ship dashboard [01:05].")
  })

  test("falls back to notes.md when structured notes are missing", async () => {
    const meetingPath = await writeMeeting({ notesMd: "# Summary\nFrom markdown only" })
    const markdown = await exportMeetingAsMarkdown(meetingPath, "plain")
    expect(markdown).toContain("# Sync")
    expect(markdown).toContain("From markdown only")
  })

  test("obsidian fallback wraps notes.md with frontmatter", async () => {
    const meetingPath = await writeMeeting({ notesMd: "Raw notes" })
    const markdown = await exportMeetingAsMarkdown(meetingPath, "obsidian")
    expect(markdown).toContain("title: Sync")
    expect(markdown).toContain("Raw notes")
  })
})
