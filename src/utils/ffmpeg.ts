export function buildExtractAudioCommand(inputPath: string, outputPath: string): string[] {
  return ["ffmpeg", "-y", "-i", inputPath, "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", outputPath]
}
