import { describe, expect, test } from "bun:test"

import { renderNotesMarkdownLines } from "./render-notes-markdown"

describe("renderNotesMarkdownLines", () => {
  test("renders headings and bullets", () => {
    const lines = renderNotesMarkdownLines("# Summary\n\n- Item one\nBody text")
    expect(lines.length).toBeGreaterThan(3)
    const serialized = lines.map((l) => JSON.stringify(l.text)).join("\n")
    expect(serialized).toContain("Summary")
    expect(serialized).toContain("Item one")
  })

  test("renders blockquote numbered list and rule", () => {
    const lines = renderNotesMarkdownLines("---\n> Quote\n1. First\n**bold**")
    const serialized = lines.map((l) => JSON.stringify(l.text)).join("\n")
    expect(serialized).toContain("Quote")
    expect(serialized).toContain("First")
    expect(serialized).toContain("bold")
  })
})
