import { afterEach, describe, expect, test } from "bun:test"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import {
  defaultGranaryConfig,
  getConfigValue,
  loadGranaryConfig,
  saveGranaryConfig,
  setConfigValue,
} from "./granary-config"

describe("granary-config", () => {
  let tempDir = ""

  afterEach(async () => {
    if (tempDir) await rm(tempDir, { recursive: true, force: true })
    tempDir = ""
  })

  test("defaultGranaryConfig enables social analysis by default", () => {
    expect(defaultGranaryConfig("/tmp/granary").social.enabled).toBe(true)
  })

  test("defaultGranaryConfig sets daemon.autoProcess to true", () => {
    expect(defaultGranaryConfig("/tmp/granary").daemon.autoProcess).toBe(true)
  })

  test("loadGranaryConfig returns empty object when config file is missing", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-config-"))
    await expect(loadGranaryConfig(tempDir)).resolves.toEqual({})
  })

  test("loadGranaryConfig parses daemon.autoProcess from config.json", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-config-"))
    await Bun.write(
      join(tempDir, "config.json"),
      JSON.stringify({ daemon: { autoProcess: false } }),
    )

    await expect(loadGranaryConfig(tempDir)).resolves.toEqual({
      daemon: { autoProcess: false },
    })
  })

  test("getConfigValue reads daemon.autoProcess", () => {
    expect(getConfigValue({ daemon: { autoProcess: false } }, "daemon.autoProcess")).toBe(false)
    expect(getConfigValue({}, "daemon.autoProcess")).toBeUndefined()
  })

  test("setConfigValue parses boolean daemon.autoProcess", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "granary-config-"))

    const disabled = setConfigValue({}, "daemon.autoProcess", "false")
    expect(disabled.daemon?.autoProcess).toBe(false)

    const enabled = setConfigValue(disabled, "daemon.autoProcess", "true")
    expect(enabled.daemon?.autoProcess).toBe(true)

    await saveGranaryConfig(tempDir, enabled)
    await expect(loadGranaryConfig(tempDir)).resolves.toEqual({
      daemon: { autoProcess: true },
    })
  })
})
