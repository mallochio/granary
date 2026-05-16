import { describe, expect, test } from "bun:test"

import { createInterhumanExtension } from "./index"
import { createExtensionRegistry } from "../../extension-api/extension-registry"

describe("createInterhumanExtension", () => {
  test("registers an Interhuman-backed provider when given client dependencies", async () => {
    const requests: Request[] = []
    const registry = createExtensionRegistry()

    await registry.load(createInterhumanExtension({
      apiKey: "test-key",
      fetch: async (request) => {
        requests.push(request as Request)
        return new Response(JSON.stringify({ signals: [{ signal: "hesitation", start: 1, end: 2, probability: "high" }] }), { status: 200 })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    }))

    const result = await registry.socialAnalysisProviders.get("interhuman")?.analyzeClip("clip.mp4")

    expect(requests[0].headers.get("authorization")).toBe("Bearer test-key")
    expect(result?.signals).toEqual([{ signal: "hesitation", startMs: 1000, endMs: 2000, probability: "high" }])
  })
})
