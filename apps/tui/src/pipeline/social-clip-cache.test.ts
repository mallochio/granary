import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import { analyzeClipWithCache, hashClipFile } from "./social-clip-cache"

describe("social clip cache", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("reuses cached response for identical clip bytes", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-social-cache-"))
    const clipPath = join(tempDir, "clip.mp4")
    await Bun.write(clipPath, "same-bytes")

    let calls = 0
    const first = await analyzeClipWithCache({
      clipPath,
      cacheDir: join(tempDir, "cache"),
      analyze: async () => {
        calls += 1
        return { signals: [{ signal: "engagement", startMs: 0, endMs: 1000 }] }
      },
    })
    const second = await analyzeClipWithCache({
      clipPath,
      cacheDir: join(tempDir, "cache"),
      analyze: async () => {
        calls += 1
        return { signals: [] }
      },
    })

    expect(first.signals).toHaveLength(1)
    expect(second.signals).toHaveLength(1)
    expect(calls).toBe(1)
    expect(await hashClipFile(clipPath)).toHaveLength(64)
  })
})
