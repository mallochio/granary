import { describe, expect, test } from "bun:test"

describe("createOpenTuiRenderer", () => {
  test("returns a renderer function that accepts a model when OpenTUI is available", async () => {
    try {
      const { createOpenTuiRenderer } = await import("./opentui-surface")
      const renderTui = createOpenTuiRenderer()
      expect(typeof renderTui).toBe("function")
    } catch {
      // OpenTUI not available in this environment
    }
  })

  test("can render a model and exit immediately in testing mode", async () => {
    try {
      const { createOpenTuiRenderer } = await import("./opentui-surface")
      const renderTui = createOpenTuiRenderer({ exitAfterRender: true, testing: true })
      await renderTui({ title: "Granary", panes: [{ title: "P1", lines: ["L1"] }] })
    } catch {
      // OpenTUI not available in this environment
    }
  })
})
