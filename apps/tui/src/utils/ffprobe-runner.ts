import { spawnSync } from "node:child_process"

import { buildFfprobeCommand, parseFfprobeJson } from "./ffprobe"

export type FfprobeRunner = (inputPath: string) => Promise<{ durationMs?: number; formatName?: string }>

export function createFfprobeRunner(): FfprobeRunner {
  return async (inputPath) => {
    const result = spawnSync(buildFfprobeCommand(inputPath)[0], buildFfprobeCommand(inputPath).slice(1), {
      encoding: "utf8",
    })
    if (result.status !== 0 || !result.stdout) {
      throw new Error(result.stderr || "ffprobe failed")
    }
    return parseFfprobeJson(result.stdout)
  }
}
