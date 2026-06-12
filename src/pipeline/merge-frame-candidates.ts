import type { FrameCuration } from "../domain/frame-curation"
import type { VisualFrameCandidate } from "../domain/visual-frame"
import { dedupeVisualFrameCandidates } from "./plan-visual-frame-candidates"
import type { VisualFramesConfig } from "./visual-frames-config"

export function mergeFrameCandidates(input: {
  heuristic: VisualFrameCandidate[]
  curation?: FrameCuration
  config: VisualFramesConfig
}): VisualFrameCandidate[] {
  const merged = [...input.heuristic]

  if (input.curation) {
    for (const pick of input.curation.selected) {
      const nearby = merged.find(
        (candidate) => Math.abs(candidate.startMs - pick.startMs) < input.config.minGapMs / 2,
      )
      if (nearby) {
        if (nearby.trigger !== "curator") {
          nearby.captionHint = pick.reason || nearby.captionHint
        }
        continue
      }

      merged.push({
        startMs: pick.startMs,
        trigger: "curator",
        priority: 85,
        captionHint: pick.reason,
        linkedTranscriptId: pick.linkedTranscriptId,
      })
    }
  }

  return dedupeVisualFrameCandidates(merged, input.config)
}
