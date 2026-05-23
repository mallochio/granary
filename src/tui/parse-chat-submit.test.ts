import { describe, expect, test } from "bun:test"

import { parseChatSubmit } from "./parse-chat-submit"

describe("parseChatSubmit", () => {
  test("strips /all prefix and forces all scope", () => {
    expect(parseChatSubmit("/all What were Q3 decisions?", "meeting")).toEqual({
      scope: "all",
      query: "What were Q3 decisions?",
    })
  })

  test("uses chatScope when no prefix", () => {
    expect(parseChatSubmit("timeline summary", "all")).toEqual({
      scope: "all",
      query: "timeline summary",
    })
    expect(parseChatSubmit("timeline summary", "meeting")).toEqual({
      scope: "meeting",
      query: "timeline summary",
    })
  })
})
