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

  test("syncs key when present in input env but not in .env", () => {
    let writtenPath = ""
    let writtenContent = ""
    const commandsRun: string[][] = []

    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home", OPENROUTER_API_KEY: "new-key" },
      readTextFile: () => "",
      writeTextFile: (path, content) => {
        writtenPath = path
        writtenContent = content
      },
      platform: "darwin",
      runCommandSync: (cmd, args) => {
        commandsRun.push([cmd, ...args])
        return { status: 0, stdout: "", stderr: "" }
      },
    })

    expect(config.env.OPENROUTER_API_KEY).toBe("new-key")
    expect(writtenPath).toBe("/tmp/granary-home/.env")
    expect(writtenContent).toContain("OPENROUTER_API_KEY=new-key")
    const addCommand = commandsRun.find(cmd => cmd.includes("add-generic-password") && cmd.includes("OPENROUTER_API_KEY"))
    expect(addCommand).toEqual([
      "security", "add-generic-password", "-U", "-s", "ai.granary", "-a", "OPENROUTER_API_KEY", "-w", "new-key"
    ])
  })

  test("retrieves missing key from Keychain", () => {
    let writtenPath = ""
    let writtenContent = ""
    const commandsRun: string[][] = []

    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home" },
      readTextFile: () => "",
      writeTextFile: (path, content) => {
        writtenPath = path
        writtenContent = content
      },
      platform: "darwin",
      runCommandSync: (cmd, args) => {
        commandsRun.push([cmd, ...args])
        if (args.includes("find-generic-password") && args.includes("MISTRAL_API_KEY")) {
          return { status: 0, stdout: "mistral-key\n", stderr: "" }
        }
        return { status: 44, stdout: "", stderr: "" }
      },
    })

    expect(config.env.MISTRAL_API_KEY).toBe("mistral-key")
    expect(writtenPath).toBe("/tmp/granary-home/.env")
    expect(writtenContent).toContain("MISTRAL_API_KEY=mistral-key")
    expect(commandsRun.some(cmd => cmd.includes("MISTRAL_API_KEY"))).toBe(true)
  })

  test("retrieves missing key from shell-env keychain", () => {
    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home", USER: "sid" },
      readTextFile: () => "INTERHUMAN_API_KEY=\n",
      writeTextFile: () => {},
      platform: "darwin",
      runCommandSync: (cmd, args) => {
        if (args.includes("ai.granary") && args.includes("INTERHUMAN_API_KEY")) {
          return { status: 0, stdout: "\n", stderr: "" }
        }
        if (args.includes("shell-env/INTERHUMAN_API_KEY")) {
          return { status: 0, stdout: "interhuman-key\n", stderr: "" }
        }
        return { status: 44, stdout: "", stderr: "" }
      },
    })

    expect(config.env.INTERHUMAN_API_KEY).toBe("interhuman-key")
  })

  test("retrieves missing interhuman key from legacy shell-env alias without account", () => {
    const commandsRun: string[][] = []
    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home", USER: "sid" },
      readTextFile: () => "INTERHUMAN_API_KEY=\n",
      writeTextFile: () => {},
      platform: "darwin",
      runCommandSync: (cmd, args) => {
        commandsRun.push([cmd, ...args])
        if (args.includes("ai.granary") && args.includes("INTERHUMAN_API_KEY")) {
          return { status: 44, stdout: "", stderr: "" }
        }
        if (args.includes("shell-env/INTERHUMAN_API_KEY")) {
          return { status: 44, stdout: "", stderr: "" }
        }
        if (args.includes("shell-env/CINTERHUMAN_API_KEY") && !args.includes("-a")) {
          return { status: 0, stdout: "legacy-interhuman-key\n", stderr: "" }
        }
        return { status: 44, stdout: "", stderr: "" }
      },
    })

    expect(config.env.INTERHUMAN_API_KEY).toBe("legacy-interhuman-key")
    expect(commandsRun.some((cmd) => cmd.includes("shell-env/CINTERHUMAN_API_KEY"))).toBe(true)
  })

  test("does not spawn security tool if key matches .env", () => {
    let writtenPath = ""
    let writtenContent = ""
    const commandsRun: string[][] = []

    const config = createExecutableRuntimeConfig({
      env: { GRANARY_HOME: "/tmp/granary-home", OPENROUTER_API_KEY: "existing-key" },
      readTextFile: () => "OPENROUTER_API_KEY=existing-key\n",
      writeTextFile: (path, content) => {
        writtenPath = path
        writtenContent = content
      },
      platform: "darwin",
      runCommandSync: (cmd, args) => {
        commandsRun.push([cmd, ...args])
        return { status: 0, stdout: "", stderr: "" }
      },
    })

    expect(config.env.OPENROUTER_API_KEY).toBe("existing-key")
    expect(writtenPath).toBe("")
    const opKeyCommands = commandsRun.filter(cmd => cmd.includes("OPENROUTER_API_KEY"))
    expect(opKeyCommands).toEqual([])
  })
})

describe("parseEnvFile", () => {
  test("parses simple quoted env files", () => {
    expect(parseEnvFile("# comment\nA=1\nB='two'\nC=\"three\"\n")).toEqual({ A: "1", B: "two", C: "three" })
  })
})
