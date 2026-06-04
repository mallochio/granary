import { join } from "node:path"

export function presentationSegmentsPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "presentation.segments.json")
}

export function presentationDeckPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "presentation.deck.json")
}

export function presentationAnalysisPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "presentation.analysis.json")
}
