import { describe, expect, test } from "bun:test"

import interhumanExtension from "./index"
import { createExtensionRegistry } from "../../extension-api/extension-registry"

describe("interhuman extension", () => {
  test("registers stub that fails fast without an API key", async () => {
    const registry = createExtensionRegistry()
    await registry.load(interhumanExtension)
    const provider = registry.socialAnalysisProviders.get("interhuman")
    expect(provider).toBeDefined()
    await expect(provider!.analyzeClip("clip.mp4")).rejects.toThrow("INTERHUMAN_API_KEY")
  })
})
