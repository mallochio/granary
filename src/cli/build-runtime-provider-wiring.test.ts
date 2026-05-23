import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildDefaultRuntime } from "./build-runtime"

describe("buildDefaultRuntime provider wiring", () => {
  let granaryHome = ""
  afterEach(async () => {
    if (granaryHome) await rm(granaryHome, { recursive: true, force: true })
  })

  test("passes env provider config and built-in registry to process commands", async () => {
    granaryHome = await mkdtemp(join(tmpdir(), "granary-runtime-"))
    const seen: unknown[] = []
    const runtime = buildDefaultRuntime({
      granaryHome,
      env: {
        GRANARY_TRANSCRIPTION_PROVIDER: "demo",
        GRANARY_SOCIAL_PROVIDER: "demo",
        GRANARY_LLM_PROVIDER: "demo",
      },
      stdout: { write() {} },
      runCli: async (_args, options) => {
        seen.push({ hasRegistry: !!options.registry, providerConfig: options.providerConfig })
        return { exitCode: 0 }
      },
    })

    const result = await runtime.run(["process", "m1"])

    expect(result.exitCode).toBe(0)
    expect(seen).toEqual([{
      hasRegistry: true,
      providerConfig: {
        transcriptionProviderId: "demo",
        socialProviderId: "demo",
        llmProviderId: "demo",
        interhumanApiKey: undefined,
        openRouterApiKey: undefined,
        openRouterModel: undefined,
        mistralApiKey: undefined,
        mistralTranscriptionModel: undefined,
      },
    }])
  })

  test("registers the Mistral provider when MISTRAL_API_KEY is set", async () => {
    granaryHome = await mkdtemp(join(tmpdir(), "granary-runtime-mistral-"))
    const runtime = buildDefaultRuntime({
      granaryHome,
      env: {
        GRANARY_TRANSCRIPTION_PROVIDER: "mistral",
        GRANARY_SOCIAL_PROVIDER: "demo",
        GRANARY_LLM_PROVIDER: "demo",
        MISTRAL_API_KEY: "mistral-key",
      },
      stdout: { write() {} },
      runCli: async (_args, options) => {
        expect(options.registry?.transcriptionProviders.has("mistral")).toBe(true)
        return { exitCode: 0 }
      },
    })

    await runtime.run(["process", "m1"])
  })
})
