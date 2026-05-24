import { describe, expect, test } from "bun:test"

import { createTuiTestEnv, stripAnsi } from "./tui-test-harness"

describe("tui-test-harness", () => {
  test("stripAnsi removes color codes", () => {
    expect(stripAnsi("\u001B[31mhello\u001B[0m")).toBe("hello")
  })

  test("createTuiTestEnv renders without a real TTY", async () => {
    const env = await createTuiTestEnv({ width: 40, height: 10 })
    try {
      await env.renderOnce()
      expect(env.captureFrame().length).toBeGreaterThan(0)
    } finally {
      env.destroy()
    }
  })
})
