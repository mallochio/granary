import { describe, expect, test } from "bun:test"

import { doctor } from "./doctor"

describe("doctor", () => {
  test("reports missing api keys and ffmpeg checks", async () => {
    const result = await doctor({ env: {}, hasCommand: async () => false })

    expect(result.ok).toBe(false)
    expect(result.checks).toContainEqual({ name: "ffmpeg", ok: false })
    expect(result.checks).toContainEqual({ name: "INTERHUMAN_API_KEY", ok: false })
  })
})
