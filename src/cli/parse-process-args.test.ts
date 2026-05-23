import { describe, expect, test } from "bun:test"

import { parseProcessArgs } from "./parse-process-args"

describe("parseProcessArgs", () => {
  test("parses demo and from flags", () => {
    expect(parseProcessArgs(["process", "m1", "--demo"])).toEqual({
      meetingId: "m1",
      demo: true,
      from: "scratch",
    })
    expect(parseProcessArgs(["process", "m1", "--from", "social"])).toEqual({
      meetingId: "m1",
      demo: false,
      from: "social",
    })
  })
})
