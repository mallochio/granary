import { describe, expect, test } from "bun:test"

import { renderMeetingText } from "./render-meeting"

describe("renderMeetingText", () => {
  test("includes notes when provided", () => {
    const output = renderMeetingText({
      title: "Planning",
      transcriptRows: [],
      socialSignals: [],
      notes: "# Notes\n- Follow up",
    })

    expect(output).toContain("# Notes")
    expect(output).toContain("- Follow up")
  })
})
