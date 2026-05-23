import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry", () => {
  test("lets an extension register a social analysis provider by id", async () => {
    const registry = createExtensionRegistry()

    await registry.load(async (granary) => {
      granary.registerSocialAnalysisProvider("interhuman", {
        async analyzeClip() {
          return { signals: [] }
        },
      })
    })

    expect(registry.socialAnalysisProviders.get("interhuman")).toBeDefined()
  })
})
