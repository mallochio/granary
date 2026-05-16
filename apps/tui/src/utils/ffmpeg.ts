export function buildExtractAudioCommand(inputPath: string, outputPath: string): string[] {
  return ["ffmpeg", "-y", "-i", inputPath, "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", outputPath]
}

export function buildSpeakerClipCommand(input: {
  inputPath: string
  outputPath: string
  startMs: number
  endMs: number
}): string[] {
  return [
    "ffmpeg",
    "-y",
    "-ss",
    seconds(input.startMs),
    "-to",
    seconds(input.endMs),
    "-i",
    input.inputPath,
    "-vf",
    "scale='min(1280,iw)':-2",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "28",
    "-c:a",
    "aac",
    "-b:a",
    "96k",
    input.outputPath,
  ]
}

function seconds(ms: number): string {
  return (ms / 1000).toFixed(3)
}
