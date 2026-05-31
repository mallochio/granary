export type FfprobeResult = {
  durationMs?: number
  formatName?: string
  width?: number
  height?: number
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
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>
  }
  const durationSec = data.format?.duration ? Number.parseFloat(data.format.duration) : Number.NaN
  const videoStream = data.streams?.find((stream) => stream.codec_type === "video" && stream.width && stream.height)
  return {
    durationMs: Number.isFinite(durationSec) ? Math.round(durationSec * 1000) : undefined,
    formatName: data.format?.format_name,
    width: videoStream?.width,
    height: videoStream?.height,
  }
}
