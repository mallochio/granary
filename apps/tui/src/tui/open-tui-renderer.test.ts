import { describe, expect, test } from "bun:test"

import { renderTuiModel, renderTuiModelText } from "./open-tui-renderer"

describe("renderTuiModel", () => {
  test("renders model panes through an injected OpenTUI surface", () => {
    const calls: Array<{ title: string; lines: string[] }> = []

    renderTuiModel({
      title: "Granary",
      panes: [{ title: "Meetings", lines: ["> Planning processed", "  Retro imported"] }],
    }, {
      setTitle(title) { calls.push({ title, lines: [] }) },
      addPane(title, lines) { calls.push({ title, lines }) },
    })

    expect(calls).toEqual([
      { title: "Granary", lines: [] },
      { title: "Meetings", lines: ["> Planning processed", "  Retro imported"] },
    ])
  })

  test("renderTuiModelText flattens title panes and lines", () => {
    const text = renderTuiModelText({
      title: "Granary",
      panes: [{ title: "Meetings", lines: ["> Planning processed", "  Retro imported"] }],
    })
    expect(text).toBe("Granary\nMeetings\n> Planning processed\n  Retro imported")
  })
})
