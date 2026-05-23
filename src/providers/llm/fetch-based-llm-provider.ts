export function createFetchBasedLlmProvider(input: {
  baseUrl: string
  apiKey: string
  model: string
  fetch?: typeof fetch
}) {
  const fetchFn = input.fetch ?? fetch

  return {
    async complete(prompt: string) {
      const response = await fetchFn(`${input.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${input.apiKey}`,
        },
        body: JSON.stringify({
          model: input.model,
          messages: [{ role: "user", content: prompt }],
        }),
      })

      if (!response.ok) {
        throw new Error(`LLM API error: ${response.status} ${response.statusText}`)
      }

      const data = await response.json()
      return { text: data.choices[0].message.content }
    },
  }
}
