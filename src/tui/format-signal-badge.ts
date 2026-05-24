import type { NormalizedSocialSignal } from "../domain/social-signal"
import type { SocialSignalTimelineEvent } from "../domain/timeline"

type SignalBadgeInput = Pick<NormalizedSocialSignal, "signal" | "probability" | "attribution"> |
  Pick<SocialSignalTimelineEvent, "signal" | "probability">

export function formatSignalBadge(signal: SignalBadgeInput): string {
  const probability = "probability" in signal && signal.probability ? ` (${signal.probability})` : ""
  const caveat = "attribution" in signal && signal.attribution?.caveat ? " [!]" : ""
  return `${signal.signal}${probability}${caveat}`
}

export function formatTranscriptLineWithSignals(input: {
  startMs: number
  speakerId: string
  text: string
  linkedSignalIds?: string[]
  signalsById: Map<string, { id: string; signal: string; probability?: "low" | "medium" | "high"; attribution?: NormalizedSocialSignal["attribution"] }>
}): string {
  const badges = (input.linkedSignalIds ?? [])
    .map((id) => input.signalsById.get(id))
    .filter((signal): signal is NonNullable<typeof signal> => Boolean(signal))
    .map((signal) => `[${formatSignalBadge(signal)}]`)
    .join(" ")

  const badgesSuffix = badges ? ` ${badges}` : ""
  return `${formatTime(input.startMs)} ${input.speakerId}: ${input.text}${badgesSuffix}`
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `[${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}]`
}
