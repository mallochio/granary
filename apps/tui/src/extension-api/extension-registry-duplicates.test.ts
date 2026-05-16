import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry", () => {
  test("rejects duplicate social analysis provider ids", async () => {
    const registry = createExtensionRegistry()
    const provider = {
      async analyzeClip() {
        return { signals: [] }
      },
    }

    await registry.load(async (granary) => {
      granary.registerSocialAnalysisProvider("interhuman", provider)
    })

    expect(
      registry.load(async (granary) => {
        granary.registerSocialAnalysisProvider("interhuman", provider)
      }),
    ).rejects.toThrow('social analysis provider "interhuman" is already registered')
  })
})
