import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "../../extension-api/extension-registry"
import { createInterhumanExtension } from "./index"

describe("createInterhumanExtension", () => {
  test("registers an Interhuman-backed provider when given client dependencies", async () => {
    const requests: { url: string; init: RequestInit }[] = []
    const registry = createExtensionRegistry()

    await registry.load(createInterhumanExtension({
      apiKey: "test-key",
      fetch: async (url, init) => {
        requests.push({ url, init })
        return new Response(JSON.stringify({
          signals: [{ type: "hesitation", start: 1, end: 2, probability: "high" }],
          engagement_state: [{ start: 2, end: 3, state: "engaged" }],
        }), { status: 200 })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    }))

    const result = await registry.socialAnalysisProviders.get("interhuman")?.analyzeClip("clip.mp4")

    expect(requests[0].url).toBe("https://api.interhuman.ai/v1/upload/analyze")
    expect(requests[0].init.headers.Authorization).toBe("Bearer test-key")
    expect(result?.signals).toEqual([
      { signal: "hesitation", startMs: 1000, endMs: 2000, probability: "high", rationale: undefined },
      { signal: "engaged", startMs: 2000, endMs: 3000, probability: undefined, rationale: undefined, modality: "multimodal" },
    ])
  })
})
