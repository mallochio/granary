import { describe, expect, test } from "bun:test"

import { DEFAULT_PRESENTATION_CONFIG, resolvePresentationConfig } from "./presentation-config"

describe("resolvePresentationConfig", () => {
  test("defaults to frames_only without cloud vision", () => {
    expect(resolvePresentationConfig({}).mode).toBe("frames_only")
    expect(resolvePresentationConfig({}).memory.enabled).toBe(false)
  })

  test("deck_with_memory enables memory when not explicitly disabled", () => {
    expect(resolvePresentationConfig({ mode: "deck_with_memory" }).memory.enabled).toBe(true)
  })

  test("defaults curator to disabled", () => {
    expect(resolvePresentationConfig({}).curator.enabled).toBe(false)
    expect(resolvePresentationConfig({}).curator.previewIntervalMs).toBe(45_000)
  })

  test("merges deck_with_memory overrides", () => {
    const config = resolvePresentationConfig({
      mode: "deck_with_memory",
      memory: { enabled: true, maxSnippets: 3 },
      vision: { model: "google/gemini-3-flash-preview" },
    })

    expect(config.mode).toBe("deck_with_memory")
    expect(config.memory.enabled).toBe(true)
    expect(config.memory.maxSnippets).toBe(3)
    expect(config.vision.model).toBe("google/gemini-3-flash-preview")
    expect(DEFAULT_PRESENTATION_CONFIG.limits.maxImagesPerRequest).toBeGreaterThan(0)
  })
})
