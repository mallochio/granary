import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "../extension-api/extension-registry"
import demoExtension from "../extensions/demo"
import { listRegisteredProviders } from "./doctor-providers"

describe("listRegisteredProviders", () => {
  test("lists registered provider ids", async () => {
    const registry = createExtensionRegistry()
    await registry.load(demoExtension)
    const providers = listRegisteredProviders(registry)
    expect(providers.apiVersion).toBe(2)
    expect(providers.transcription).toContain("demo")
    expect(providers.llm).toContain("demo")
  })
})
