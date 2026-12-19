import { describe, expect, test } from "bun:test"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { loadExtensionHost } from "./load-extension-host"

describe("loadExtensionHost", () => {
  test("registers built-in providers for the configured keys", async () => {
    const granaryHome = await mkdtemp(join(tmpdir(), "granary-load-host-"))
    await writeFile(join(granaryHome, "config.json"), "{}\n")
    const host = await loadExtensionHost({ OPENROUTER_API_KEY: "test-key" }, granaryHome)

    expect([...host.registry.llmProviders.keys()].sort()).toEqual(["demo", "openrouter"])
    expect([...host.registry.transcriptionProviders.keys()].sort()).toEqual(["demo", "mistral"])
  })
})
