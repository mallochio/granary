export type VisualFrameTrigger =
  | "visual_phrase"
  | "curator"
  | "long_monologue"
  | "social_emphasis"
  | "sparse_sample"

export type VisualFrameRecord = {
  id: string
  startMs: number
  path: string
  trigger: VisualFrameTrigger
  caption?: string
  linkedTranscriptId?: string
}

export type VisualFramesManifest = {
  meetingId: string
  frames: VisualFrameRecord[]
  extractedAt: string
}

export type VisualFrameCandidate = {
  startMs: number
  trigger: VisualFrameTrigger
  priority: number
  linkedTranscriptId?: string
  captionHint?: string
}
