import { describe, expect, test } from "bun:test"

import { parseProcessArgs } from "./parse-process-args"

describe("parseProcessArgs", () => {
  test("parses demo, dry-run, and from flags", () => {
    expect(parseProcessArgs(["process", "m1", "--demo"])).toEqual({
      meetingId: "m1",
      demo: true,
      dryRun: false,
      from: "scratch",
    })
    expect(parseProcessArgs(["process", "m1", "--dry-run"])).toEqual({
      meetingId: "m1",
      demo: false,
      dryRun: true,
      from: "scratch",
    })
    expect(parseProcessArgs(["process", "m1", "--from", "social"])).toEqual({
      meetingId: "m1",
      demo: false,
      dryRun: false,
      from: "social",
    })
  })
})
