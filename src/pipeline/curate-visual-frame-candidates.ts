import type { ResolvedPresentationConfig } from "../config/presentation-config"
import type { FrameCuration, PreviewFramesManifest } from "../domain/frame-curation"
import type { SpeakerTranscript } from "../domain/transcript"
import type { VisualFrameCandidate } from "../domain/visual-frame"
import type { VisionLlmProvider } from "../extension-api/extension-registry"
import { formatMmSs } from "../utils/format-mm-ss"
import { previewFrameAbsolutePath } from "./frame-curation-artifacts"
import { FRAME_CURATION_SYSTEM_PROMPT, parseFrameCuration } from "./parse-frame-curation"

export async function curateVisualFrameCandidates(input: {
  meetingId: string
  meetingPath: string
  meetingTitle: string
  transcript: SpeakerTranscript
  previewManifest: PreviewFramesManifest
  heuristicCandidates: VisualFrameCandidate[]
  config: ResolvedPresentationConfig
  visionProvider: VisionLlmProvider
}): Promise<FrameCuration> {
  const curator = input.config.curator
  const model = curator.model || input.config.vision.model
  const batches = chunkPreviewFrames(input.previewManifest.frames, curator.maxImagesPerRequest)
  const selected: FrameCuration["selected"] = []

  for (const batch of batches) {
    const prompt = buildCurationPrompt({
      meetingTitle: input.meetingTitle,
      transcript: input.transcript,
      previewFrames: batch,
      heuristicCandidates: curator.includeHeuristicHints ? input.heuristicCandidates : [],
      maxOutputFrames: input.config.limits.maxSlidesPerMeeting,
    })

    const result = await input.visionProvider.completeWithImages({
      system: FRAME_CURATION_SYSTEM_PROMPT,
      prompt,
      images: batch.map((frame) => ({
        path: previewFrameAbsolutePath(input.meetingPath, frame.path),
        mimeType: "image/jpeg",
        label: `${frame.id} @ ${formatMmSs(frame.startMs)}`,
      })),
      temperature: 0.1,
      maxTokens: 4096,
    })

    const parsed = parseFrameCuration(result.text, {
      meetingId: input.meetingId,
      model,
      previewFrameCount: input.previewManifest.frames.length,
    })

    for (const pick of parsed.selected) {
      const snapped = snapToPreview(pick.startMs, input.previewManifest.frames, curator.maxPreviewSnapMs)
      selected.push({
        ...pick,
        startMs: snapped.startMs,
        previewFrameId: snapped.previewFrameId ?? pick.previewFrameId,
      })
    }
  }

  const deduped = dedupeCuratedPicks(selected, 5000)

  return {
    meetingId: input.meetingId,
    model,
    curatedAt: new Date().toISOString(),
    previewFrameCount: input.previewManifest.frames.length,
    selected: deduped,
    droppedHeuristicCount: Math.max(0, input.heuristicCandidates.length - deduped.length),
  }
}

function buildCurationPrompt(input: {
  meetingTitle: string
  transcript: SpeakerTranscript
  previewFrames: PreviewFramesManifest["frames"]
  heuristicCandidates: VisualFrameCandidate[]
  maxOutputFrames: number
}): string {
  const transcriptLines = input.transcript.segments
    .slice(0, 80)
    .map((segment) => `[${formatMmSs(segment.startMs)}] ${segment.text}`)
    .join("\n")

  const previewLines = input.previewFrames
    .map((frame) => `- ${frame.id} @ ${formatMmSs(frame.startMs)}`)
    .join("\n")

  const heuristicLines = input.heuristicCandidates.length
    ? input.heuristicCandidates
        .map((candidate) => `- ${formatMmSs(candidate.startMs)} (${candidate.trigger}): ${candidate.captionHint ?? ""}`)
        .join("\n")
    : "None"

  return `Meeting: ${input.meetingTitle}

You are curating timestamps for high-quality meeting screenshots. Preview frames are low-resolution samples from the recording.

Transcript excerpt:
${transcriptLines}

Preview frames in this batch:
${previewLines}

Heuristic candidate timestamps (hints only, may be wrong):
${heuristicLines}

Return JSON only:
{
  "selected": [
    {
      "startMs": <number>,
      "previewFrameId": "<id from preview list>",
      "reason": "<short caption>",
      "source": "curator"
    }
  ],
  "droppedHeuristicCount": <number>
}

Rules:
- Pick up to ${input.maxOutputFrames} timestamps where on-screen content changes meaningfully (new slide, chart, demo step).
- Ignore gallery-only faces with no shared content.
- Prefer moments aligned with speech about visuals.
- Use startMs from the matching preview frame id when possible.
- Do not invent preview frame ids.`
}

function chunkPreviewFrames<T>(frames: T[], batchSize: number): T[][] {
  if (frames.length === 0) return []
  const batches: T[][] = []
  for (let index = 0; index < frames.length; index += batchSize) {
    batches.push(frames.slice(index, index + batchSize))
  }
  return batches
}

function snapToPreview(
  startMs: number,
  frames: PreviewFramesManifest["frames"],
  maxSnapMs: number,
): { startMs: number; previewFrameId?: string } {
  let best = frames[0]
  let bestDistance = Number.POSITIVE_INFINITY

  for (const frame of frames) {
    const distance = Math.abs(frame.startMs - startMs)
    if (distance < bestDistance) {
      bestDistance = distance
      best = frame
    }
  }

  if (!best || bestDistance > maxSnapMs) {
    return { startMs }
  }

  return { startMs: best.startMs, previewFrameId: best.id }
}

function dedupeCuratedPicks(picks: FrameCuration["selected"], minGapMs: number): FrameCuration["selected"] {
  const sorted = [...picks].sort((a, b) => a.startMs - b.startMs)
  const selected: FrameCuration["selected"] = []

  for (const pick of sorted) {
    if (selected.some((existing) => Math.abs(existing.startMs - pick.startMs) < minGapMs)) continue
    selected.push(pick)
  }

  return selected
}
