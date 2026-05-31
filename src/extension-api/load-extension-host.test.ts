import { describe, expect, test } from "bun:test"
import { mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { loadExtensionHost } from "./load-extension-host"

describe("loadExtensionHost", () => {
  test("registers non-stub interhuman provider when key is set", async () => {
    const granaryHome = await mkdtemp(join(tmpdir(), "granary-load-host-"))
    await writeFile(join(granaryHome, "config.json"), "{}\n")
    const host = await loadExtensionHost({
      GRANARY_SOCIAL_PROVIDER: "interhuman",
      INTERHUMAN_API_KEY: "test-key",
    }, granaryHome)
    const provider = host.registry.socialAnalysisProviders.get("interhuman")
    expect(provider).toBeDefined()

    try {
      await provider?.analyzeClip(join(granaryHome, "missing.mp4"))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      expect(message.includes("INTERHUMAN_API_KEY is not set")).toBe(false)
    }
  })
})
