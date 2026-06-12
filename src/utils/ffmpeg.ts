export function buildExtractAudioCommand(inputPath: string, outputPath: string): string[] {
  return ["ffmpeg", "-y", "-i", inputPath, "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", outputPath]
}

export function buildSampleVideoFramesCommand(input: {
  inputPath: string
  outputPattern: string
  fps: number
  maxFrames: number
}): string[] {
  return ["ffmpeg", "-y", "-i", input.inputPath, "-vf", `fps=${input.fps}`, "-frames:v", String(input.maxFrames), "-pix_fmt", "rgb24", input.outputPattern]
}

export function buildSampleVideoFrameAtCommand(input: {
  inputPath: string
  outputPath: string
  timestampMs: number
}): string[] {
  return ["ffmpeg", "-y", "-ss", seconds(input.timestampMs), "-i", input.inputPath, "-frames:v", "1", "-pix_fmt", "rgb24", input.outputPath]
}

export function buildExtractJpegFrameAtCommand(input: {
  inputPath: string
  outputPath: string
  timestampMs: number
  widthPx?: number
  quality?: number
}): string[] {
  const args = [
    "ffmpeg",
    "-y",
    "-ss",
    seconds(input.timestampMs),
    "-i",
    input.inputPath,
    "-frames:v",
    "1",
  ]
  if (input.widthPx) {
    args.push("-vf", `scale=${input.widthPx}:-2`)
  }
  args.push("-q:v", String(input.quality ?? 2), input.outputPath)
  return args
}

export function buildSpeakerClipCommand(input: {
  inputPath: string
  outputPath: string
  startMs: number
  endMs: number
  crop?: { x: number; y: number; width: number; height: number }
}): string[] {
  const videoFilter = input.crop
    ? `crop=${input.crop.width}:${input.crop.height}:${input.crop.x}:${input.crop.y},scale='min(1280,iw)':-2`
    : "scale='min(1280,iw)':-2"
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
    videoFilter,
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
