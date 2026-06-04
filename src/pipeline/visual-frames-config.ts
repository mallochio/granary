export type VisualFramesConfig = {
  maxFrames: number
  minGapMs: number
  longMonologueMs: number
  sparseSampleIntervalMs: number
}

export const DEFAULT_VISUAL_FRAMES_CONFIG: VisualFramesConfig = {
  maxFrames: 20,
  minGapMs: 5000,
  longMonologueMs: 30_000,
  sparseSampleIntervalMs: 90_000,
}
