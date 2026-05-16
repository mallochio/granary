import { describe, expect, test } from "bun:test"

import { createOpenRouterLlmProvider } from "./openrouter-llm-provider"

describe("openrouter LLM provider", () => {
  test("sends prompt to OpenRouter API and returns completion", async () => {
    let fetchArgs: any[] = []
    const provider = createOpenRouterLlmProvider({
      apiKey: "test-key",
      model: "test-model",
      fetch: async (...args) => {
        fetchArgs = args
        return new Response(JSON.stringify({
          choices: [{ message: { content: "OpenRouter response" } }]
        }))
      }
    })

    const result = await provider.complete({ prompt: "Hello" })

    expect(result.text).toBe("OpenRouter response")
    expect(fetchArgs[0]).toBe("https://openrouter.ai/api/v1/chat/completions")
    expect(fetchArgs[1].method).toBe("POST")
    expect(fetchArgs[1].headers).toEqual({
      "Authorization": "Bearer test-key",
      "Content-Type": "application/json",
      "HTTP-Referer": "https://github.com/davebcn87/granary",
      "X-Title": "Granary"
    })
    const body = JSON.parse(fetchArgs[1].body)
    expect(body.model).toBe("test-model")
    expect(body.messages).toEqual([{ role: "user", content: "Hello" }])
  })

  test("uses default model if none provided", async () => {
    let fetchArgs: any[] = []
    const provider = createOpenRouterLlmProvider({
      apiKey: "test-key",
      fetch: async (...args) => {
        fetchArgs = args
        return new Response(JSON.stringify({
          choices: [{ message: { content: "response" } }]
        }))
      }
    })

    await provider.complete({ prompt: "Hello" })
    const body = JSON.parse(fetchArgs[1].body)
    expect(body.model).toBe("anthropic/claude-3-haiku") // Fast, cheap default
  })
})
