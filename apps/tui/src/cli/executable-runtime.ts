import { homedir } from "node:os"
import { join } from "node:path"

export function createExecutableRuntimeConfig(input: { env: Record<string, string | undefined> }): { granaryHome: string } {
  return { granaryHome: input.env.GRANARY_HOME ?? join(homedir(), ".granary") }
}
