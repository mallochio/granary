import { describe, expect, test } from "bun:test"

import { InterhumanClient } from "./interhuman-client"

describe("InterhumanClient", () => {
  test("uploads a clip with bearer authentication and normalizes upload-analyze response", async () => {
    const requests: { url: string; init: RequestInit }[] = []
    const client = new InterhumanClient({
      apiKey: "test-key",
      fetch: async (url, init) => {
        requests.push({ url, init })
        return new Response(JSON.stringify({
          signals: [{
            type: "hesitation",
            start: 1,
            end: 2,
            probability: 0.95,
            rationale: "Long pause",
          }],
          engagement_state: [{ start: 2, end: 3, state: "engaged" }],
          conversation_quality: {
            overall: { quality_index: 85, clarity: 90, energy: 70 },
            timeline: [{ start: 0, end: 5, values: { quality_index: 82, rapport: 88 } }],
          },
        }), {
          status: 200,
          headers: { "X-Correlation-ID": "corr-123" },
        })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    })

    const result = await client.analyzeClip("clip.mp4")

    expect(requests[0].url).toBe("https://api.interhuman.ai/v1/upload/analyze")
    expect(requests[0].init.headers.Authorization).toBe("Bearer test-key")
    const body = requests[0].init.body as FormData
    expect(body.getAll("include[]")).toEqual(["conversation_quality_overall", "conversation_quality_timeline"])
    expect(result.requestId).toBe("corr-123")
    expect(result.signals).toEqual([
      {
        signal: "hesitation",
        startMs: 1000,
        endMs: 2000,
        probability: 0.95,
        rationale: "Long pause",
      },
      {
        signal: "engaged",
        startMs: 2000,
        endMs: 3000,
        probability: undefined,
        rationale: undefined,
        modality: "multimodal",
      },
    ])
    expect(result.quality).toEqual({
      score: 85,
      dimensions: { clarity: 90, energy: 70 },
      timeline: [{ startMs: 0, endMs: 5000, values: { quality_index: 82, rapport: 88 } }],
    })
  })

  test("skips malformed signals and engagement entries", async () => {
    const client = new InterhumanClient({
      apiKey: "test-key",
      fetch: async () => new Response(JSON.stringify({
        signals: [{ type: "confusion" }, { type: "engagement", start: 1, end: 2 }],
        engagement_state: [{ state: "neutral" }, { start: 3, end: 4, state: "neutral" }],
      }), { status: 200 }),
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    })

    const result = await client.analyzeClip("clip.mp4")

    expect(result.signals).toEqual([
      { signal: "engagement", startMs: 1000, endMs: 2000, probability: undefined, rationale: undefined },
      { signal: "neutral", startMs: 3000, endMs: 4000, probability: undefined, rationale: undefined, modality: "multimodal" },
    ])
  })
})
