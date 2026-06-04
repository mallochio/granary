import { artifactPaths } from "./process-stage-artifacts"

export function presentationSegmentsPath(meetingPath: string): string {
  return artifactPaths(meetingPath).presentationSegmentsPath
}

export function presentationDeckPath(meetingPath: string): string {
  return artifactPaths(meetingPath).presentationDeckPath
}

export function presentationAnalysisPath(meetingPath: string): string {
  return artifactPaths(meetingPath).presentationAnalysisPath
}
