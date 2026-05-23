export type SocialSignalProbability = "low" | "medium" | "high" | number

export type SocialSignalModality = "audio" | "video" | "text" | "multimodal"

export type RawSocialSignal = {
  signal: string
  startMs: number
  endMs: number
  probability?: SocialSignalProbability
  rationale?: string
  modality?: SocialSignalModality
}

export type NormalizedSocialSignal = RawSocialSignal & {
  id: string
  speakerId: string
  clipId?: string
}
