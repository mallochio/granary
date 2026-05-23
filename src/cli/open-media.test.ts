import { afterEach, describe, expect, test } from "bun:test"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { buildOpenMediaCommand } from "./open-media"

describe("buildOpenMediaCommand", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
  })

  test("builds ffplay command with seek offset", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-open-media-"))
    const mediaPath = join(tempDir, "media", "original.mp4")
    await mkdir(join(tempDir, "media"), { recursive: true })
    await Bun.write(mediaPath, "video")

    const command = buildOpenMediaCommand({
      meetingPath: tempDir,
      media: { kind: "video", originalPath: "media/original.mp4" },
      atMs: 82_000,
      platform: "linux",
    })
    expect(command[0]).toBe("ffplay")
    expect(command.join(" ")).toContain("-ss")
    expect(command.join(" ")).toContain("00:01:22")
  })
})
