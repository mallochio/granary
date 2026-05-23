export function overlapMs(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart))
}

export type TranscriptRowForSignals = {
  id: string
  speakerId: string
  startMs: number
  endMs: number
  text: string
}

export type SocialSignalForAttachment = {
  id: string
  speakerId?: string
  startMs: number
  endMs: number
  signal: string
}

export type TranscriptRowWithSignals = TranscriptRowForSignals & {
  signalIds: string[]
  signalLabels: string[]
}

export function attachSignalsToTranscriptRows(
  rows: TranscriptRowForSignals[],
  signals: SocialSignalForAttachment[],
): TranscriptRowWithSignals[] {
  return rows.map((row) => {
    const overlapping = signals
      .filter((signal) => {
        if (signal.speakerId && signal.speakerId !== row.speakerId) return false
        return overlapMs(row.startMs, row.endMs, signal.startMs, signal.endMs) > 0
      })
      .map((signal) => ({
        signal,
        overlap: overlapMs(row.startMs, row.endMs, signal.startMs, signal.endMs),
      }))
      .sort((a, b) => b.overlap - a.overlap)

    const bestOverlap = overlapping[0]?.overlap ?? 0
    const best = overlapping.filter((entry) => entry.overlap === bestOverlap).map((entry) => entry.signal)

    return {
      ...row,
      signalIds: best.map((signal) => signal.id),
      signalLabels: best.map((signal) => signal.signal),
    }
  })
}
