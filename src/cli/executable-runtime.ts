import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"

export function createExecutableRuntimeConfig(input: {
  env: Record<string, string | undefined>
  readTextFile?: (path: string) => string | undefined
}): { granaryHome: string; env: Record<string, string | undefined> } {
  const granaryHome = input.env.GRANARY_HOME ?? join(homedir(), ".granary")
  const envFile = readGranaryEnvFile(join(granaryHome, ".env"), input.readTextFile)
  return { granaryHome, env: { ...envFile, ...input.env } }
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
