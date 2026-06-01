import { describe, expect, test } from "bun:test"

import { doctor } from "./doctor"

describe("doctor", () => {
  test("reports missing api keys and ffmpeg checks", async () => {
    const result = await doctor({
      env: {},
      async hasCommand() { return false },
    })

    expect(result.ok).toBe(false)
    expect(result.checks.some((check) => check.name === "ffmpeg" && !check.ok)).toBe(true)
  })

  test("reports ok when all dependencies and keys are present", async () => {
    const result = await doctor({
      env: {
        GRANARY_LLM_PROVIDER: "openrouter",
        GRANARY_TRANSCRIPTION_PROVIDER: "mistral",
        GRANARY_SOCIAL_PROVIDER: "interhuman",
        INTERHUMAN_API_KEY: "present",
        OPENROUTER_API_KEY: "present",
        MISTRAL_API_KEY: "present",
      },
      async hasCommand() { return true },
    })

    expect(result.ok).toBe(true)
    expect(result.checks.filter((check) => check.required !== false).every((check) => check.ok)).toBe(true)
  })

  test("reports social disabled info and skips interhuman key checks", async () => {
    const result = await doctor({
      env: { GRANARY_SOCIAL_PROVIDER: "interhuman" },
      granaryConfig: { social: { enabled: false } },
      async hasCommand() { return true },
    })
    expect(result.checks.some((check) => check.name === "social_disabled" && check.ok)).toBe(true)
    expect(result.checks.some((check) => check.name === "INTERHUMAN_API_KEY")).toBe(false)
    expect(result.checks.some((check) => check.name === "interhuman_stub_warning")).toBe(false)
  })
})
