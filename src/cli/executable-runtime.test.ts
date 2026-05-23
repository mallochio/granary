import { describe, expect, test } from "bun:test"

import { createExecutableRuntimeConfig } from "./executable-runtime"

describe("createExecutableRuntimeConfig", () => {
  test("derives granary home from env override", () => {
    const config = createExecutableRuntimeConfig({ env: { GRANARY_HOME: "/tmp/granary-home" } })

    expect(config.granaryHome).toBe("/tmp/granary-home")
  })
})
