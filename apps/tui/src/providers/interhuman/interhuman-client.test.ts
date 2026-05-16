import { describe, expect, test } from "bun:test"

import { InterhumanClient } from "./interhuman-client"

describe("InterhumanClient", () => {
  test("uploads a clip with bearer authentication and normalizes signals", async () => {
    const requests: Request[] = []
    const client = new InterhumanClient({
      apiKey: "test-key",
      fetch: async (request) => {
        requests.push(request as Request)
        return new Response(JSON.stringify({ signals: [{ signal: "hesitation", start: 1, end: 2, probability: "high", rationale: "pause" }] }), { status: 200 })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    })

    const result = await client.analyzeClip("clip.mp4")

    expect(requests[0].headers.get("authorization")).toBe("Bearer test-key")
    expect(result.signals).toEqual([{ signal: "hesitation", startMs: 1000, endMs: 2000, probability: "high", rationale: "pause" }])
  })
})
