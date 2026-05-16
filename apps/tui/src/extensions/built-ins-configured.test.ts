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

  test("uses real OpenRouter provider when API key is supplied", async () => {
    const requests: any[] = []
    const registry = createExtensionRegistry()

    await loadExtensions(registry, createBuiltInExtensions({
      openRouterApiKey: "or-key",
      openRouterModel: "custom-model",
      fetch: async (url, init) => {
        requests.push({ url, init })
        return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 })
      },
    }))

    const provider = registry.llmProviders.get("openrouter")
    expect(provider).toBeDefined()
    await provider!.complete({ prompt: "hello" })

    expect(requests[0].init.headers["Authorization"]).toBe("Bearer or-key")
    expect(JSON.parse(requests[0].init.body).model).toBe("custom-model")
  })

  test("uses real AssemblyAI provider when API key is supplied", async () => {
    let requests = 0
    const registry = createExtensionRegistry()

    await loadExtensions(registry, createBuiltInExtensions({
      assemblyAiApiKey: "aai-key",
      fetch: async () => {
        requests++
        return new Response(JSON.stringify({ upload_url: "x", id: "x", status: "error", error: "mocked abort" }))
      },
      readFile: async () => new Uint8Array([]),
      assemblyAiPollIntervalMs: 0
    }))

    const provider = registry.transcriptionProviders.get("assemblyai")
    expect(provider).toBeDefined()
    
    // We expect it to fail quickly on the mocked error response, but we just want to verify it was registered and called
    try {
      await provider!.transcribe({ audioPath: "x", meetingId: "x" })
    } catch (e) {}

    expect(requests).toBeGreaterThan(0)
  })
})
