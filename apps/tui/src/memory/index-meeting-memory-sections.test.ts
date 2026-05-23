import { describe, expect, test } from "bun:test"

import { extractMemoryDocuments } from "./index-meeting-memory"

describe("extractMemoryDocuments note sections", () => {
  test("chunks markdown headings into separate documents", () => {
    const docs = extractMemoryDocuments({
      meetingId: "m1",
      transcript: { speakers: [], segments: [] },
      notes: "## Decisions\nShip in Q3\n\n## Action Items\n- File ticket",
    })
    expect(docs.some((doc) => doc.kind === "decision")).toBe(true)
    expect(docs.some((doc) => doc.kind === "action_item")).toBe(true)
  })
})
