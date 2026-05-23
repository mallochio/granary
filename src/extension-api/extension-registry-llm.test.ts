import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry", () => {
  test("lets an extension register an llm provider by id", async () => {
    const registry = createExtensionRegistry()

    await registry.load(async (granary) => {
      granary.registerLlmProvider("openrouter", {
        async complete() {
          return { text: "summary" }
        },
      })
    })

    expect(registry.llmProviders.get("openrouter")).toBeDefined()
  })
})
