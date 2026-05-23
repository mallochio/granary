import { describe, expect, test } from "bun:test"

import type { ChatTuiDeps } from "./chat-opentui"

describe("chat-opentui deps contract", () => {
  test("ChatTuiDeps requires granaryHome, listMeetings, and onSubmit", () => {
    const deps: ChatTuiDeps = {
      granaryHome: "/tmp/test",
      listMeetings: async () => [],
      onSubmit: async () => ({ role: "assistant", content: "ok" }),
    }
    expect(deps.granaryHome).toBe("/tmp/test")
    expect(deps.listMeetings).toBeInstanceOf(Function)
    expect(deps.onSubmit).toBeInstanceOf(Function)
  })

  test("ChatTuiDeps accepts optional meetingId and initialScope", () => {
    const deps: ChatTuiDeps = {
      granaryHome: "/tmp/test",
      meetingId: "meeting-1",
      initialScope: "meeting",
      listMeetings: async () => [{ id: "meeting-1", title: "Test" }],
      onSubmit: async () => ({ role: "assistant", content: "ok" }),
    }
    expect(deps.meetingId).toBe("meeting-1")
    expect(deps.initialScope).toBe("meeting")
  })

  test("onSubmit receives scope, meetingId, and text", async () => {
    let captured: { meetingId?: string; text: string; scope: string } | undefined
    const deps: ChatTuiDeps = {
      granaryHome: "/tmp/test",
      meetingId: "m1",
      listMeetings: async () => [],
      onSubmit: async (input) => {
        captured = input
        return { role: "assistant", content: "response" }
      },
    }
    await deps.onSubmit({ meetingId: "m1", text: "hello", scope: "meeting" })
    expect(captured).toEqual({ meetingId: "m1", text: "hello", scope: "meeting" })
  })

  test("onSubmit supports sources in response", async () => {
    const deps: ChatTuiDeps = {
      granaryHome: "/tmp/test",
      listMeetings: async () => [],
      onSubmit: async () => ({
        role: "assistant",
        content: "answer",
        sources: [{ meetingTitle: "Meeting A", snippet: "relevant text" }],
      }),
    }
    const result = await deps.onSubmit({ text: "query", scope: "all" })
    expect(result.sources).toHaveLength(1)
    expect(result.sources?.[0]?.meetingTitle).toBe("Meeting A")
  })
})
