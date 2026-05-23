import { spawnSync } from "node:child_process"

export function createShellCommandRunner(input: {
  spawn(command: string[]): { status: number | null; stderr?: string | Buffer }
} = { spawn: (command) => spawnSync(command[0], command.slice(1)) }) {
  return async (command: string[]): Promise<void> => {
    const result = input.spawn(command)
    if (result.status !== 0) throw new Error(String(result.stderr || `Command failed: ${command.join(" ")}`))
  }
}
