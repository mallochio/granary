import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "../../extension-api/extension-registry"
import demoExtension from "./index"

describe("demo extension", () => {
  test("registers local demo transcription social and llm providers", async () => {
    const registry = createExtensionRegistry()

    await registry.load(demoExtension)

    expect(registry.transcriptionProviders.get("demo")).toBeDefined()
    expect(registry.socialAnalysisProviders.get("demo")).toBeDefined()
    expect(registry.llmProviders.get("demo")).toBeDefined()
  })
})
