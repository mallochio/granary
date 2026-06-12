export function formatPreviewFrameId(startMs: number): string {
  const totalSeconds = Math.floor(startMs / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  const millis = startMs % 1000
  return `p_${pad2(minutes)}_${pad2(seconds)}_${String(millis).padStart(3, "0")}`
}

export function previewImageFileName(frameId: string): string {
  return `${frameId}.jpg`
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0")
}
