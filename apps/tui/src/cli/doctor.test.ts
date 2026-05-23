import { describe, expect, test } from "bun:test"

import { doctor } from "./doctor"

describe("doctor", () => {
  test("reports missing api keys and ffmpeg checks", async () => {
    const result = await doctor({
      env: {},
      async hasCommand() { return false },
    })

    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual({ name: "MISTRAL_API_KEY", ok: false })
    expect(result.checks).toContainEqual({ name: "OPENROUTER_API_KEY", ok: false })
    expect(result.checks).toContainEqual({ name: "INTERHUMAN_API_KEY", ok: false })
    expect(result.checks).toContainEqual({ name: "ffmpeg", ok: false })
  })

  test("reports ok when all dependencies and keys are present", async () => {
    const result = await doctor({
      env: {
        INTERHUMAN_API_KEY: "present",
        OPENROUTER_API_KEY: "present",
        MISTRAL_API_KEY: "present",
      },
      async hasCommand() { return true },
    })

    expect(result.ok).toBe(true)
    expect(result.checks).toContainEqual({ name: "MISTRAL_API_KEY", ok: true })
    expect(result.checks).toContainEqual({ name: "OPENROUTER_API_KEY", ok: true })
    expect(result.checks).toContainEqual({ name: "INTERHUMAN_API_KEY", ok: true })
    expect(result.checks).toContainEqual({ name: "ffmpeg", ok: true })
  })
})
