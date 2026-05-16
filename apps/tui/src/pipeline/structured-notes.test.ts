import { describe, expect, test } from "bun:test"

import { parseStructuredNotes } from "./structured-notes"

describe("parseStructuredNotes", () => {
  test("extracts known markdown sections and timestamp citations", () => {
    const notes = parseStructuredNotes(`# Summary\nWe aligned on launch [00:12].\n\n# Decisions\nShip dashboard [01:05].\n\n# Action Items\nSid follows up [02:00].`)

    expect(notes.sections.map(s => s.kind)).toEqual(["summary", "decisions", "action_items"])
    expect(notes.sections[0].content).toContain("aligned")
    expect(notes.sections[0].citations).toEqual(["00:12"])
    expect(notes.sections[1].citations).toEqual(["01:05"])
  })
})
