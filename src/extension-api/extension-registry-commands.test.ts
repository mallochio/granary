import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"

describe("extension registry", () => {
  test("lets an extension register a command by id", async () => {
    const registry = createExtensionRegistry()

    await registry.load(async (granary) => {
      granary.registerCommand("doctor", {
        async run() {
          return { exitCode: 0 }
        },
      })
    })

    expect(registry.commands.get("doctor")).toBeDefined()
  })
})
