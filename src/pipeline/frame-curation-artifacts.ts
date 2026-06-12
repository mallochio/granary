import { join } from "node:path"

import { artifactPaths } from "./process-stage-artifacts"

export function previewFramesDir(meetingPath: string): string {
  return join(meetingPath, "analysis", "frames", "preview")
}

export function previewFramesManifestPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "frames.preview.manifest.json")
}

export function frameCurationPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "frames.curation.json")
}

export function previewFrameAbsolutePath(meetingPath: string, relativePath: string): string {
  return join(meetingPath, "analysis", relativePath)
}

export function frameCurationArtifactPaths(meetingPath: string) {
  const base = artifactPaths(meetingPath)
  return {
    ...base,
    previewFramesManifestPath: previewFramesManifestPath(meetingPath),
    frameCurationPath: frameCurationPath(meetingPath),
    previewFramesDir: previewFramesDir(meetingPath),
  }
}
