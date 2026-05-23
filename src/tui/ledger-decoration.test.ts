import { describe, expect, test } from "bun:test"

import { styleTranscriptLine } from "./ledger-decoration"

describe("styleTranscriptLine", () => {
  test("returns styled text when signal badges present", () => {
    const styled = styleTranscriptLine("[00:01] s1: hello [engagement (high)]")
    expect(styled).toBeDefined()
    expect(JSON.stringify(styled)).toContain("chunks")
  })
})
