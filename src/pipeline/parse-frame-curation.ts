import type { CuratedFramePick, FrameCuration } from "../domain/frame-curation"

export const FRAME_CURATION_SYSTEM_PROMPT = "granary-frame-curation-v1"

export function parseFrameCuration(text: string, fallback: {
  meetingId: string
  model: string
  previewFrameCount: number
}): FrameCuration {
  const jsonText = extractJsonBlock(text)
  try {
    const parsed = JSON.parse(jsonText) as Partial<FrameCuration>
    return normalizeFrameCuration(parsed, fallback)
  } catch {
    return {
      meetingId: fallback.meetingId,
      model: fallback.model,
      curatedAt: new Date().toISOString(),
      previewFrameCount: fallback.previewFrameCount,
      selected: [],
      droppedHeuristicCount: 0,
    }
  }
}

function extractJsonBlock(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fenced) return fenced[1].trim()
  const start = text.indexOf("{")
  const end = text.lastIndexOf("}")
  if (start >= 0 && end > start) return text.slice(start, end + 1)
  return text
}

function normalizeFrameCuration(
  parsed: Partial<FrameCuration>,
  fallback: { meetingId: string; model: string; previewFrameCount: number },
): FrameCuration {
  const selected = (parsed.selected ?? [])
    .filter((pick) => typeof pick?.startMs === "number")
    .map((pick) => normalizePick(pick as CuratedFramePick))

  return {
    meetingId: parsed.meetingId ?? fallback.meetingId,
    model: parsed.model ?? fallback.model,
    curatedAt: parsed.curatedAt ?? new Date().toISOString(),
    previewFrameCount: parsed.previewFrameCount ?? fallback.previewFrameCount,
    selected,
    droppedHeuristicCount: parsed.droppedHeuristicCount ?? 0,
  }
}

function normalizePick(pick: CuratedFramePick): CuratedFramePick {
  return {
    startMs: pick.startMs,
    source: pick.source ?? "curator",
    previewFrameId: pick.previewFrameId,
    reason: pick.reason ?? "Curated visual moment",
    linkedTranscriptId: pick.linkedTranscriptId,
  }
}
