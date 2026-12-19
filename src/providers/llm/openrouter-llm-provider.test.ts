import { describe, expect, test } from "bun:test"

import {
  DEFAULT_OPENROUTER_MODEL,
  createOpenRouterLlmProvider,
} from "./openrouter-llm-provider"

describe("openrouter LLM provider", () => {
  test("sends prompt to OpenRouter API and returns completion", async () => {
    let fetchArgs: [string, RequestInit] | [] = []
    const provider = createOpenRouterLlmProvider({
      apiKey: "test-key",
      model: "test-model",
      fetch: async (...args) => {
        fetchArgs = args as [string, RequestInit]
        return new Response(JSON.stringify({
          choices: [{ message: { content: "OpenRouter response" } }],
        }))
      },
    })

    const result = await provider.complete({ prompt: "Hello" })

    expect(result.text).toBe("OpenRouter response")
    expect(fetchArgs[0]).toBe("https://openrouter.ai/api/v1/chat/completions")
    expect(fetchArgs[1].method).toBe("POST")
    expect(fetchArgs[1].headers).toEqual({
      "Authorization": "Bearer test-key",
      "Content-Type": "application/json",
      "HTTP-Referer": "https://github.com/mallochio/granary",
      "X-Title": "Granary",
    })
    const body = JSON.parse(fetchArgs[1].body as string)
    expect(body.model).toBe("test-model")
    expect(body.messages).toEqual([{ role: "user", content: "Hello" }])
  })

  test("uses DeepSeek V4 Flash as the default model when none is provided", async () => {
    let fetchArgs: [string, RequestInit] | [] = []
    const provider = createOpenRouterLlmProvider({
      apiKey: "test-key",
      fetch: async (...args) => {
        fetchArgs = args as [string, RequestInit]
        return new Response(JSON.stringify({
          choices: [{ message: { content: "response" } }],
        }))
      },
    })

    await provider.complete({ prompt: "Hello" })
    const body = JSON.parse(fetchArgs[1].body as string)
    expect(body.model).toBe(DEFAULT_OPENROUTER_MODEL)
    expect(DEFAULT_OPENROUTER_MODEL).toBe("deepseek/deepseek-v4-flash")
  })

  test("throws when OpenRouter returns no completion content", async () => {
    const provider = createOpenRouterLlmProvider({
      apiKey: "test-key",
      fetch: async () => new Response(JSON.stringify({ choices: [] })),
    })

    await expect(provider.complete({ prompt: "Hello" })).rejects.toThrow("missing completion content")
  })

  test("requests strict JSON schema output only when a schema is given", async () => {
    const bodies: Array<Record<string, unknown>> = []
    const provider = createOpenRouterLlmProvider({
      apiKey: "test-key",
      fetch: async (_url, init) => {
        bodies.push(JSON.parse(init?.body as string))
        return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }))
      },
    })
    const schema = { type: "object", properties: {}, additionalProperties: false }

    await provider.complete({ prompt: "Notes", jsonSchema: { name: "meeting_notes", schema } })
    await provider.complete({ prompt: "Notes" })

    expect(bodies[0].response_format).toEqual({
      type: "json_schema",
      json_schema: { name: "meeting_notes", strict: true, schema },
    })
    expect("response_format" in bodies[1]).toBe(false)
  })
})
