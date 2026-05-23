import { describe, expect, test } from "bun:test"

import { GRANARY_VERSION } from "./version"

describe("GRANARY_VERSION", () => {
  test("matches package.json semver", async () => {
    const pkg = await Bun.file(new URL("../../package.json", import.meta.url)).json()
    expect(GRANARY_VERSION).toBe(pkg.version)
  })
})
