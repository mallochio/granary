import { describe, expect, test } from "bun:test"

import { InterhumanClient } from "./interhuman-client"

describe("InterhumanClient", () => {
  test("uploads a clip with bearer authentication and normalizes signals", async () => {
    const requests: { url: string; init: RequestInit }[] = []
    const client = new InterhumanClient({
      apiKey: "test-key",
      fetch: async (url, init) => {
        requests.push({ url, init })
        return new Response(JSON.stringify({ 
          signals: [{ 
            signal: "hesitation", 
            timestamp_start_ms: 1000, 
            timestamp_end_ms: 2000, 
            probability: 0.95, 
            rationale: "Long pause",
            modality: "audio"
          }],
          quality: { score: 85, dimensions: { clarity: 90 } }
        }), { status: 200 })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    })

    const result = await client.analyzeClip("clip.mp4")

    expect(requests[0].init.headers.Authorization).toBe("Bearer test-key")
    expect(result.signals).toEqual([{ 
      signal: "hesitation", 
      startMs: 1000, 
      endMs: 2000, 
      probability: 0.95, 
      rationale: "Long pause",
      modality: "audio"
    }])
    expect(result.quality?.score).toBe(85)
  })

  test("skips malformed signals without timestamp boundaries", async () => {
    const client = new InterhumanClient({
      apiKey: "test-key",
      fetch: async () => new Response(JSON.stringify({ signals: [{ signal: "confusion" }, { signal: "engagement", start: 1, end: 2 }] }), { status: 200 }),
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    })

    const result = await client.analyzeClip("clip.mp4")

    expect(result.signals).toEqual([{ signal: "engagement", startMs: 1000, endMs: 2000, probability: undefined, rationale: undefined, modality: undefined }])
  })
})
