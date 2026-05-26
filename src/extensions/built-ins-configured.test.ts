import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "../extension-api/extension-registry"
import { loadExtensions } from "../extension-api/load-extensions"
import { createBuiltInExtensions } from "./built-ins"

describe("createBuiltInExtensions", () => {
  test("uses real Interhuman provider when API key and dependencies are supplied", async () => {
    const requests: { url: string; init: RequestInit }[] = []
    const registry = createExtensionRegistry()

    await loadExtensions(registry, createBuiltInExtensions({
      interhumanApiKey: "key",
      fetch: async (url, init) => {
        requests.push({ url, init })
        return new Response(JSON.stringify({ signals: [] }), { status: 200 })
      },
      readFile: async () => new Blob(["video"], { type: "video/mp4" }),
    }))

    await registry.socialAnalysisProviders.get("interhuman")?.analyzeClip("clip.mp4")

    expect(requests[0].url).toBe("https://api.interhuman.ai/v1/upload/analyze")
    expect(requests[0].init.headers.Authorization).toBe("Bearer key")
  })

  test("uses real OpenRouter provider when API key is supplied", async () => {
    const requests: { url: string; init: RequestInit }[] = []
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
    await provider?.complete({ prompt: "hello" })

    expect(requests[0].init.headers.Authorization).toBe("Bearer or-key")
    expect(JSON.parse(requests[0].init.body).model).toBe("custom-model")
  })

  test("uses real Mistral Voxtral provider when API key is supplied", async () => {
    let requests = 0
    const registry = createExtensionRegistry()

    await loadExtensions(registry, createBuiltInExtensions({
      mistralApiKey: "mistral-key",
      fetch: async () => {
        requests++
        return new Response(JSON.stringify({
          segments: [{ speaker_id: "0", start: 1, end: 2, text: "Hello" }],
        }))
      },
      readFile: async () => new Uint8Array([]),
    }))

    const provider = registry.transcriptionProviders.get("mistral")
    expect(provider).toBeDefined()

    const result = await provider?.transcribe("audio.wav")
    expect(requests).toBe(1)
    expect(result.segments[0].text).toBe("Hello")
  })
})
