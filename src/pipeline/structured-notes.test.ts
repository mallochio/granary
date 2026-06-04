import { describe, expect, test } from "bun:test"

import { parseStructuredNotes } from "./structured-notes"

describe("parseStructuredNotes", () => {
  test("extracts known markdown sections and timestamp citations", () => {
    const notes = parseStructuredNotes("# Summary\nWe aligned on launch [00:12].\n\n# Decisions\nShip dashboard [01:05].\n\n# Action Items\nSid follows up [02:00].")

    expect(notes.sections.map(s => s.kind)).toEqual(["summary", "decisions", "action_items"])
    expect(notes.sections[0].content).toContain("aligned")
    expect(notes.sections[0].citations).toEqual(["00:12"])
    expect(notes.sections[1].citations).toEqual(["01:05"])
  })

  test("parses presentation and slides section", () => {
    const notes = parseStructuredNotes(
      "# Presentation & Slides\nDeck covered Q3 forecast with two charts [05:00].",
    )

    expect(notes.sections).toHaveLength(1)
    expect(notes.sections[0].kind).toBe("presentation")
    expect(notes.sections[0].content).toContain("Q3 forecast")
  })

  test("extracts visual attachments from markdown image embeds", () => {
    const notes = parseStructuredNotes(
      "# Decisions\n![Pricing slide](frames/f_00_10_000.jpg)\nApprove plan [00:10].",
    )

    expect(notes.sections[0].attachments?.[0]).toEqual({
      frameId: "f_00_10_000",
      path: "frames/f_00_10_000.jpg",
      caption: "Pricing slide",
      startMs: 10_000,
    })
  })
})
