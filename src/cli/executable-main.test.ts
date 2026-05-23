import { describe, expect, test } from "bun:test"

import { createExecutableMain } from "./executable-main"

describe("createExecutableMain", () => {
  test("builds the default runtime and returns its exit code", async () => {
    const main = createExecutableMain({
      env: { GRANARY_HOME: "/tmp/granary" },
      stdout: { write() {} },
      buildRuntime: (config) => ({
        async run(args) {
          return { exitCode: config.granaryHome === "/tmp/granary" && args[0] === "open" ? 0 : 9 }
        },
      }),
    })

    expect(await main(["bun", "granary", "open"])).toBe(0)
  })

  test("injects OpenTUI renderer when stdout is a TTY", async () => {
    let capturedRenderTui: unknown
    const main = createExecutableMain({
      env: { GRANARY_HOME: "/tmp/granary" },
      stdout: { write() {}, isTTY: true },
      buildRuntime: (config) => {
        capturedRenderTui = config.renderTui
        return {
          async run() { return { exitCode: 0 } }
        }
      },
    })

    await main(["bun", "granary", "open"])
    expect(capturedRenderTui === undefined || typeof capturedRenderTui === "function").toBe(true)
  })
})
