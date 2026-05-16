import { describe, expect, test } from "bun:test"

import { createBuiltInExtensions } from "./built-ins"
import { createExtensionRegistry } from "../extension-api/extension-registry"
import { loadExtensions } from "../extension-api/load-extensions"

describe("createBuiltInExtensions", () => {
  test("uses real Interhuman provider when API key and dependencies are supplied", async () => {
    const requests: Request[] = []
    const registry = createExtensionRegistry()

    await loadExtensions(registry, createBuiltInExtensions({
      interhumanApiKey: "key",
      fetch: async (request) => {
        requests.push(request as Request)
        return new Response(JSON.stringify({ signals: [] }), { status: 200 })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    }))

    await registry.socialAnalysisProviders.get("interhuman")?.analyzeClip("clip.mp4")

    expect(requests[0].headers.get("authorization")).toBe("Bearer key")
  })
})
