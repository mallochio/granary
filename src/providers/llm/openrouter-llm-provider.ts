import type { LlmProvider } from "../../extension-api/extension-registry"

/** OpenRouter model id for DeepSeek V4 Flash (notes, chat). See https://openrouter.ai/deepseek/deepseek-v4-flash */
export const DEFAULT_OPENROUTER_MODEL = "deepseek/deepseek-v4-flash"

export function createOpenRouterLlmProvider(input: {
  apiKey: string
  model?: string
  fetch?: typeof fetch
}): LlmProvider {
  const doFetch = input.fetch ?? fetch
  const model = input.model ?? DEFAULT_OPENROUTER_MODEL

  return {
    async complete({ prompt, system, temperature, maxTokens, jsonSchema }) {
      const messages: Array<{ role: string; content: string }> = []
      if (system) messages.push({ role: "system", content: system })
      messages.push({ role: "user", content: prompt })

      const response = await doFetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${input.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://github.com/mallochio/granary",
          "X-Title": "Granary",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          // https://openrouter.ai/docs/features/structured-outputs
          ...(jsonSchema && {
            response_format: {
              type: "json_schema",
              json_schema: { name: jsonSchema.name, strict: true, schema: jsonSchema.schema },
            },
          }),
        }),
      })

      if (!response.ok) {
        throw new Error(`OpenRouter API error: ${response.status} ${await response.text()}`)
      }

      const data = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const text = data.choices?.[0]?.message?.content
      if (text == null) {
        throw new Error("OpenRouter API error: missing completion content")
      }
      return { text, raw: data }
    },
  }
}
