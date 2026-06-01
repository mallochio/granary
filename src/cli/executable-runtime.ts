import { spawnSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

const TARGET_API_KEYS = [
  "OPENROUTER_API_KEY",
  "MISTRAL_API_KEY",
  "INTERHUMAN_API_KEY",
]

export function createExecutableRuntimeConfig(input: {
  env: Record<string, string | undefined>
  readTextFile?: (path: string) => string | undefined
  writeTextFile?: (path: string, content: string) => void
  platform?: string
  runCommandSync?: (command: string, args: string[]) => { status: number | null; stdout: string; stderr: string }
}): { granaryHome: string; env: Record<string, string | undefined> } {
  const granaryHome = input.env.GRANARY_HOME ?? join(homedir(), ".granary")
  const envPath = join(granaryHome, ".env")
  const envFile = readGranaryEnvFile(envPath, input.readTextFile)
  
  const mergedEnv = { ...envFile, ...input.env }
  const platform = input.platform ?? process.platform
  const runCommandSync = input.runCommandSync ?? ((cmd, args) => {
    const res = spawnSync(cmd, args, { encoding: "utf8" })
    return { status: res.status, stdout: res.stdout || "", stderr: res.stderr || "" }
  })

  let envUpdated = false

  for (const key of TARGET_API_KEYS) {
    const inputValue = input.env[key]
    if (inputValue !== undefined && inputValue !== envFile[key]) {
      envFile[key] = inputValue
      mergedEnv[key] = inputValue
      envUpdated = true
      
      if (platform === "darwin") {
        runCommandSync("security", ["add-generic-password", "-U", "-s", "ai.granary", "-a", key, "-w", inputValue])
      }
    }
  }

  for (const key of TARGET_API_KEYS) {
    if (mergedEnv[key] || platform !== "darwin") continue
    const val = readKeychainApiKey(key, runCommandSync, input.env.USER ?? process.env.USER)
    if (!val) continue
    envFile[key] = val
    mergedEnv[key] = val
    envUpdated = true
  }

  if (envUpdated) {
    const content = Object.entries(envFile)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") + "\n"
    if (input.writeTextFile) {
      input.writeTextFile(envPath, content)
    } else {
      try {
        writeFileSync(envPath, content, { encoding: "utf8", mode: 0o600 })
      } catch {
        // Ignore write failures if the directory/file isn't writable
      }
    }
  }

  return { granaryHome, env: mergedEnv }
}

function readKeychainApiKey(
  key: string,
  runCommandSync: (command: string, args: string[]) => { status: number | null; stdout: string; stderr: string },
  account: string | undefined,
) {
  const granaryKeychain = runCommandSync("security", ["find-generic-password", "-s", "ai.granary", "-a", key, "-w"])
  if (granaryKeychain.status === 0) {
    const val = granaryKeychain.stdout.trim()
    if (val) return val
  }

  const shellEnvServices = key === "INTERHUMAN_API_KEY"
    ? [`shell-env/${key}`, "shell-env/CINTERHUMAN_API_KEY"]
    : [`shell-env/${key}`]

  for (const service of shellEnvServices) {
    if (account) {
      const shellEnvByAccount = runCommandSync("security", ["find-generic-password", "-a", account, "-s", service, "-w"])
      if (shellEnvByAccount.status === 0) {
        const val = shellEnvByAccount.stdout.trim()
        if (val) return val
      }
    }

    const shellEnvNoAccount = runCommandSync("security", ["find-generic-password", "-s", service, "-w"])
    if (shellEnvNoAccount.status === 0) {
      const val = shellEnvNoAccount.stdout.trim()
      if (val) return val
    }
  }

  return undefined
}

function readGranaryEnvFile(path: string, readTextFile?: (path: string) => string | undefined) {
  try {
    const text = readTextFile ? readTextFile(path) : readFileSync(path, "utf8")
    return parseEnvFile(text ?? "")
  } catch {
    return {}
  }
}

export function parseEnvFile(text: string): Record<string, string> {
  const env: Record<string, string> = {}
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const equals = line.indexOf("=")
    if (equals <= 0) continue
    const key = line.slice(0, equals).trim()
    let value = line.slice(equals + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    env[key] = value
  }
  return env
}
