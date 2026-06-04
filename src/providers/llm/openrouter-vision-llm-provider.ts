import { readFile } from "node:fs/promises"

import type { VisionLlmProvider } from "../../extension-api/extension-registry"

export const DEFAULT_OPENROUTER_VISION_MODEL = "google/gemini-2.5-flash-preview"

type OpenRouterContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }

export function createOpenRouterVisionLlmProvider(input: {
  apiKey: string
  model?: string
  fetch?: typeof fetch
}): VisionLlmProvider {
  const doFetch = input.fetch ?? fetch
  const model = input.model ?? DEFAULT_OPENROUTER_VISION_MODEL

  return {
    async completeWithImages({ prompt, system, images, temperature, maxTokens }) {
      const content: OpenRouterContentPart[] = [{ type: "text", text: prompt }]
      for (const image of images) {
        const bytes = await readFile(image.path)
        const base64 = Buffer.from(bytes).toString("base64")
        const mime = image.mimeType ?? "image/jpeg"
        const label = image.label ? `${image.label}\n` : ""
        content.push({ type: "text", text: label })
        content.push({
          type: "image_url",
          image_url: { url: `data:${mime};base64,${base64}` },
        })
      }

      const messages: Array<{ role: string; content: OpenRouterContentPart[] | string }> = []
      if (system) messages.push({ role: "system", content: system })
      messages.push({ role: "user", content })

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
        }),
      })

      if (!response.ok) {
        throw new Error(`OpenRouter vision API error: ${response.status} ${await response.text()}`)
      }

      const data = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>
      }
      const text = data.choices?.[0]?.message?.content
      if (text == null) {
        throw new Error("OpenRouter vision API error: missing completion content")
      }
      return { text, raw: data }
    },
  }
}
