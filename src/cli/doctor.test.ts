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
        OPENROUTER_API_KEY: "present",
        MISTRAL_API_KEY: "present",
      },
      async hasCommand() { return true },
    })

    expect(result.ok).toBe(true)
    expect(result.checks.filter((check) => check.required !== false).every((check) => check.ok)).toBe(true)
  })

  test("does not check removed social or vision providers", async () => {
    const result = await doctor({
      env: { GRANARY_SOCIAL_PROVIDER: "interhuman" },
      async hasCommand() { return true },
    })
    expect(result.checks.map((check) => check.name)).toEqual(["ffmpeg", "ffprobe"])
  })
})
