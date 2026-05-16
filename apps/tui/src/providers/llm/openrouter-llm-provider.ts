import type { LlmProvider } from "../../pipeline/process-meeting"

export function createOpenRouterLlmProvider(input: {
  apiKey: string
  model?: string
  fetch?: typeof fetch
}): LlmProvider {
  const doFetch = input.fetch ?? fetch
  const model = input.model ?? "anthropic/claude-3-haiku"

  return {
    async complete({ prompt, system, temperature, maxTokens }) {
      const messages: any[] = []
      if (system) messages.push({ role: "system", content: system })
      messages.push({ role: "user", content: prompt })

      const response = await doFetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${input.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://github.com/davebcn87/granary",
          "X-Title": "Granary",
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
        }),
      })

      if (!response.ok) {
        throw new Error(`OpenRouter API error: ${response.status} ${await response.text()}`)
      }

      const data = await response.json()
      return { text: data.choices[0].message.content }
    },
  }
}
