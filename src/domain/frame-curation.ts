export type FrameCurationSource = "curator" | "heuristic" | "both"

export type CuratedFramePick = {
  startMs: number
  source: FrameCurationSource
  previewFrameId?: string
  reason: string
  linkedTranscriptId?: string
}

export type FrameCuration = {
  meetingId: string
  model: string
  curatedAt: string
  previewFrameCount: number
  selected: CuratedFramePick[]
  droppedHeuristicCount: number
}

export type PreviewFrameRecord = {
  id: string
  startMs: number
  path: string
}

export type PreviewFramesManifest = {
  meetingId: string
  frames: PreviewFrameRecord[]
  extractedAt: string
  intervalMs: number
}
