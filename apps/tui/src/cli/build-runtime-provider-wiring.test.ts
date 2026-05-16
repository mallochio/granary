import { describe, expect, test } from "bun:test"

import { buildDefaultRuntime } from "./build-runtime"

describe("buildDefaultRuntime provider wiring", () => {
  test("passes env provider config and built-in registry to process commands", async () => {
    const seen: unknown[] = []
    const runtime = buildDefaultRuntime({
      granaryHome: "/tmp/granary",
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
    expect(seen).toEqual([{ hasRegistry: true, providerConfig: { transcriptionProviderId: "demo", socialProviderId: "demo", llmProviderId: "demo", interhumanApiKey: undefined, openRouterApiKey: undefined, openRouterModel: undefined, assemblyAiApiKey: undefined } }])
  })
})
