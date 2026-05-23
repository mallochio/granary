import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { createExtensionRegistry } from "./extension-registry"
import { loadExternalExtensions } from "./load-external-extensions"

describe("loadExternalExtensions", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("loads extension module from directory", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-ext-"))
    const extensionPath = join(tempDir, "noop-stt.ts")
    await writeFile(
      extensionPath,
      `export default (granary) => { granary.registerTranscriptionProvider("noop-stt", { async transcribe() { return { speakers: [], segments: [] } } }) }`,
    )

    const registry = createExtensionRegistry()
    await loadExternalExtensions(registry, [extensionPath])
    expect(registry.transcriptionProviders.has("noop-stt")).toBe(true)
  })
})
