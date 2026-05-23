export type ClipPlanningConfig = {
  mergeGapMs: number
  paddingMs: number
  minDurationMs: number
  maxClipDurationMs: number
  maxClipsPerMeeting: number
}

export const DEFAULT_CLIP_PLANNING_CONFIG: ClipPlanningConfig = {
  mergeGapMs: 750,
  paddingMs: 500,
  minDurationMs: 3_000,
  maxClipDurationMs: 120_000,
  maxClipsPerMeeting: 50,
}
