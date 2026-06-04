import type { VisualFramesManifest } from "../domain/visual-frame"
import { frameImageFileName } from "./format-frame-id"

const FRAME_IMAGE_PATTERN = /!\[([^\]]*)\]\(frames\/([^)]+)\)/g
const FRAME_ID_PATTERN = /\b(f_\d{2}_\d{2}_\d{3})\b/g

export function enrichNotesWithFrames(markdown: string, manifest: VisualFramesManifest | undefined): string {
  if (!manifest || manifest.frames.length === 0) return markdown

  const frameById = new Map(manifest.frames.map((frame) => [frame.id, frame]))
  let enriched = ensureFrameEmbeds(markdown, frameById)
  enriched = appendVisualGallery(enriched, manifest)
  return enriched
}

function ensureFrameEmbeds(markdown: string, frameById: Map<string, { id: string; caption?: string }>): string {
  const referencedIds = new Set<string>()
  for (const match of markdown.matchAll(FRAME_ID_PATTERN)) {
    referencedIds.add(match[1])
  }
  for (const match of markdown.matchAll(FRAME_IMAGE_PATTERN)) {
    const frameId = match[2].replace(/\.jpg$/, "")
    referencedIds.add(frameId)
  }

  if (referencedIds.size === 0) return markdown

  const missingEmbeds: string[] = []
  for (const frameId of referencedIds) {
    const frame = frameById.get(frameId)
    if (!frame) continue
    const imagePath = `frames/${frameImageFileName(frameId)}`
    if (markdown.includes(imagePath)) continue
    const caption = frame.caption ?? `Visual at ${frameId}`
    missingEmbeds.push(`![${caption}](${imagePath})`)
  }

  if (missingEmbeds.length === 0) return markdown
  return `${markdown.trim()}\n\n## Visual References\n\n${missingEmbeds.join("\n\n")}\n`
}

function appendVisualGallery(
  markdown: string,
  manifest: VisualFramesManifest,
  _frameById: Map<string, { id: string; caption?: string; startMs: number }>,
): string {
  if (markdown.includes("## Visual References")) return markdown
  if (!markdown.match(FRAME_IMAGE_PATTERN) && !markdown.match(FRAME_ID_PATTERN)) {
    const unused = manifest.frames.filter((frame) => shouldIncludeInGallery(frame.trigger))
    if (unused.length === 0) return markdown

    const gallery = unused
      .slice(0, 8)
      .map((frame) => {
        const caption = frame.caption ?? `Frame at ${formatTime(frame.startMs)}`
        return `![${caption}](frames/${frameImageFileName(frame.id)})\n*${caption} — captured at ${formatTime(frame.startMs)}*`
      })
      .join("\n\n")

    return `${markdown.trim()}\n\n## Visual References\n\n${gallery}\n`
  }

  return markdown
}

function shouldIncludeInGallery(trigger: string): boolean {
  return trigger === "visual_phrase" || trigger === "long_monologue"
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}

export function extractFrameIdsFromMarkdown(markdown: string): string[] {
  const ids = new Set<string>()
  for (const match of markdown.matchAll(FRAME_ID_PATTERN)) {
    ids.add(match[1])
  }
  for (const match of markdown.matchAll(FRAME_IMAGE_PATTERN)) {
    ids.add(match[2].replace(/\.jpg$/, ""))
  }
  return [...ids]
}
