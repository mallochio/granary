import { describe, expect, test } from "bun:test"

import { createExecutableRuntimeConfig, parseEnvFile } from "./executable-runtime"

describe("createExecutableRuntimeConfig", () => {
  test("derives granary home from env override", () => {
    const config = createExecutableRuntimeConfig({ env: { GRANARY_HOME: "/tmp/granary-home" } })

    expect(config.granaryHome).toBe("/tmp/granary-home")
  })

  test("loads provider env from granary home .env", () => {
    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home" },
      readTextFile: (path) => path === "/tmp/granary-home/.env" ? "GRANARY_LLM_PROVIDER=openrouter\nOPENROUTER_API_KEY=key\n" : undefined,
    })

    expect(config.env.GRANARY_LLM_PROVIDER).toBe("openrouter")
    expect(config.env.OPENROUTER_API_KEY).toBe("key")
  })

  test("process env wins over granary home .env", () => {
    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home", GRANARY_LLM_PROVIDER: "demo" },
      readTextFile: () => "GRANARY_LLM_PROVIDER=openrouter\n",
    })

    expect(config.env.GRANARY_LLM_PROVIDER).toBe("demo")
  })
})

describe("parseEnvFile", () => {
  test("parses simple quoted env files", () => {
    expect(parseEnvFile("# comment\nA=1\nB='two'\nC=\"three\"\n")).toEqual({ A: "1", B: "two", C: "three" })
  })
})
