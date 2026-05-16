import { describe, expect, test } from "bun:test"

import { createOpenTuiRenderer } from "./opentui-surface"

describe("createOpenTuiRenderer", () => {
  test("returns a renderer function that accepts a model", () => {
    const renderTui = createOpenTuiRenderer()
    expect(typeof renderTui).toBe("function")
  })

  test("can render a model and exit immediately", async () => {
    const renderTui = createOpenTuiRenderer({ exitAfterRender: true, testing: true })
    
    // With testing: true, @opentui/core shouldn't require a real TTY
    let threw = false
    try {
      await renderTui({ title: "Granary", panes: [{ title: "P1", lines: ["L1"] }] })
    } catch (err) {
      threw = true
    }
    
    // OpenTUI testing mode creates a dummy stdout/stdin, so it shouldn't throw
    expect(threw).toBe(false)
  })
})
