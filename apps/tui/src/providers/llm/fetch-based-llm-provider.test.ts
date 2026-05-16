import { describe, expect, test } from "bun:test"

import { createFetchBasedLlmProvider } from "./fetch-based-llm-provider"

describe("fetch-based LLM provider", () => {
  test("sends prompt to API and returns completion", async () => {
    const requests: { url: string; init: RequestInit }[] = []
    const provider = createFetchBasedLlmProvider({
      baseUrl: "https://api.example.com",
      apiKey: "test-key",
      model: "test-model",
      fetch: async (url, init) => {
        requests.push({ url: url as string, init: init as RequestInit })
        return new Response(JSON.stringify({ choices: [{ message: { content: "Test response" } }] }), { status: 200 })
      },
    })

    const result = await provider.complete("Test prompt")

    expect(result.text).toBe("Test response")
    expect(requests.length).toBe(1)
    expect(requests[0].url).toBe("https://api.example.com/v1/chat/completions")
    expect(requests[0].init.headers).toEqual(expect.objectContaining({
      "Authorization": "Bearer test-key",
    }))

    const body = JSON.parse(requests[0].init.body as string)
    expect(body.model).toBe("test-model")
    expect(body.messages).toEqual([{ role: "user", content: "Test prompt" }])
  })
})
