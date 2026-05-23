export type ProcessingLogEntry = {
  stage: string
  status: "started" | "completed" | "failed"
  timestamp: string
}

const STAGE_ORDER = [
  "extracting_audio",
  "transcribing",
  "segmenting_video",
  "analyzing_social",
  "synthesizing_timeline",
  "generating_notes",
  "indexing_memory",
]

export function computeProcessingProgress(entries: ProcessingLogEntry[]): {
  percent: number
  currentStage: string
  completedStages: number
  totalStages: number
} {
  const completed = new Set<string>()
  let currentStage = "processing"

  for (const entry of entries) {
    if (entry.status === "completed" && !entry.stage.includes("processing")) {
      completed.add(entry.stage)
    }
    if (entry.status === "started") currentStage = entry.stage
  }

  const completedStages = STAGE_ORDER.filter((stage) => completed.has(stage)).length
  const totalStages = STAGE_ORDER.length
  const percent = Math.round((completedStages / totalStages) * 100)

  return { percent, currentStage, completedStages, totalStages }
}

export function formatProcessingProgress(progress: {
  percent: number
  currentStage: string
  completedStages: number
  totalStages: number
}): string {
  return `Processing ${progress.percent}% (${progress.completedStages}/${progress.totalStages}) — ${progress.currentStage}`
}
