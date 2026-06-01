import { describe, expect, test } from "bun:test"

import { defaultGranaryConfig } from "./granary-config"

describe("granary config defaults", () => {
  test("enables social analysis by default", () => {
    expect(defaultGranaryConfig("/tmp/granary").social.enabled).toBe(true)
  })
})
