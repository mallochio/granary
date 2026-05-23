import { describe, expect, test } from "bun:test"

import { createExtensionRegistry } from "./extension-registry"
import { loadExtensions } from "./load-extensions"

describe("loadExtensions", () => {
  test("loads built-in extensions into the registry in order", async () => {
    const registry = createExtensionRegistry()

    await loadExtensions(registry, [
      async (granary) => {
        granary.registerCommand("first", { async run() { return { exitCode: 0 } } })
      },
      async (granary) => {
        granary.registerCommand("second", { async run() { return { exitCode: 0 } } })
      },
    ])

    expect([...registry.commands.keys()]).toEqual(["first", "second"])
  })
})
