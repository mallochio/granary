export type FfprobeResult = {
  durationMs?: number
  formatName?: string
}

export function buildFfprobeCommand(inputPath: string): string[] {
  return [
    "ffprobe",
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    inputPath,
  ]
}

export function parseFfprobeJson(output: string): FfprobeResult {
  const data = JSON.parse(output) as {
    format?: { duration?: string; format_name?: string }
  }
  const durationSec = data.format?.duration ? Number.parseFloat(data.format.duration) : Number.NaN
  return {
    durationMs: Number.isFinite(durationSec) ? Math.round(durationSec * 1000) : undefined,
    formatName: data.format?.format_name,
  }
}
