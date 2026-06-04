import type { PresentationAnalysis } from "../domain/presentation"
import type { PresentationDeck, PresentationSegmentsFile } from "../domain/presentation-deck"
import type { VisualFramesManifest } from "../domain/visual-frame"
import { artifactPaths } from "./process-stage-artifacts"

export async function loadJsonArtifact<T>(path: string): Promise<T | undefined> {
  const file = Bun.file(path)
  if (!(await file.exists())) return undefined
  return file.json() as Promise<T>
}

export async function loadVisualFramesManifest(meetingPath: string): Promise<VisualFramesManifest | undefined> {
  return loadJsonArtifact<VisualFramesManifest>(artifactPaths(meetingPath).framesManifestPath)
}

export async function loadPresentationAnalysis(meetingPath: string): Promise<PresentationAnalysis | undefined> {
  return loadJsonArtifact<PresentationAnalysis>(artifactPaths(meetingPath).presentationAnalysisPath)
}

export async function loadPresentationSegments(meetingPath: string): Promise<PresentationSegmentsFile | undefined> {
  return loadJsonArtifact<PresentationSegmentsFile>(artifactPaths(meetingPath).presentationSegmentsPath)
}

export async function loadPresentationDeck(meetingPath: string): Promise<PresentationDeck | undefined> {
  return loadJsonArtifact<PresentationDeck>(artifactPaths(meetingPath).presentationDeckPath)
}
