import { describe, expect, test } from "bun:test"

import { createExecutableMain } from "./executable-main"

describe("createExecutableMain", () => {
  test("builds the default runtime and returns its exit code", async () => {
    const main = createExecutableMain({
      env: { GRANARY_HOME: "/tmp/granary" },
      stdout: { write() {} },
      buildRuntime: (config) => ({
        async run(args) {
          return { exitCode: config.granaryHome === "/tmp/granary" && args[0] === "list" ? 0 : 9 }
        },
      }),
    })

    expect(await main(["bun", "granary", "list"])).toBe(0)
  })
})
