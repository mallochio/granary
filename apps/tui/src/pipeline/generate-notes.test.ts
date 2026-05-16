import { describe, expect, test } from "bun:test"

import { buildNotesPrompt } from "./generate-notes"

describe("buildNotesPrompt", () => {
  test("asks for granola style notes while keeping social signals cautious", () => {
    const prompt = buildNotesPrompt({ title: "Planning", transcriptText: "Bob: unsure", socialSummary: "hesitation at 00:12" })

    expect(prompt).toContain("action items")
    expect(prompt).toContain("decisions")
    expect(prompt).toContain("Use cautious language")
    expect(prompt).toContain("hesitation at 00:12")
  })
})
