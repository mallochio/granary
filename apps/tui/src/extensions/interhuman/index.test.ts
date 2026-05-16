import { describe, expect, test } from "bun:test"

import interhumanExtension from "./index"
import { createExtensionRegistry } from "../../extension-api/extension-registry"

describe("interhuman extension", () => {
  test("registers the interhuman social analysis provider", async () => {
    const registry = createExtensionRegistry()

    await registry.load(interhumanExtension)

    expect(registry.socialAnalysisProviders.get("interhuman")).toBeDefined()
  })
})
