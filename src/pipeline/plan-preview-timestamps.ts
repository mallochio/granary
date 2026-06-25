export function planPreviewTimestamps(input: {
  durationMs: number
  intervalMs: number
  maxFrames: number
}): number[] {
  if (input.durationMs <= 0 || input.intervalMs <= 0 || input.maxFrames <= 0) return []

  const timestamps: number[] = []
  for (let ms = 0; ms < input.durationMs && timestamps.length < input.maxFrames; ms += input.intervalMs) {
    timestamps.push(ms)
  }
  return timestamps
}
