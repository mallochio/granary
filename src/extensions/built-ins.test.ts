import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "../extension-api/extension-registry"
import { loadExtensions } from "../extension-api/load-extensions"
import { builtInExtensions } from "./built-ins"

describe("builtInExtensions", () => {
  test("includes demo and interhuman extensions", async () => {
    const registry = createExtensionRegistry()

    await loadExtensions(registry, builtInExtensions)

    expect(registry.transcriptionProviders.has("demo")).toBe(true)
    expect(registry.llmProviders.has("demo")).toBe(true)
    expect(registry.socialAnalysisProviders.has("demo")).toBe(true)
    expect(registry.socialAnalysisProviders.has("interhuman")).toBe(true)
  })
})
