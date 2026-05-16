import { describe, expect, test } from "bun:test"

import { createOpenTuiRenderer } from "./opentui-surface"

describe("createOpenTuiRenderer", () => {
  test("returns a renderer function that accepts a model", () => {
    const renderTui = createOpenTuiRenderer()
    expect(typeof renderTui).toBe("function")
  })
})
