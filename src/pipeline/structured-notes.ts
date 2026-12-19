import type { GeneratedNotes, NotesSectionKind, NotesVisualAttachment } from "../domain/notes"
import { extractFrameIdsFromMarkdown } from "./enrich-notes-with-frames"
import { frameImageFileName } from "./format-frame-id"

const sectionKinds: Array<{ heading: string; kind: NotesSectionKind }> = [
  { heading: "summary", kind: "summary" },
  { heading: "decisions", kind: "decisions" },
  { heading: "action items", kind: "action_items" },
  { heading: "risks", kind: "risks" },
  { heading: "risks & blockers", kind: "risks" },
  { heading: "social & engagement observations", kind: "social_observations" },
  { heading: "presentation & slides", kind: "presentation" },
  { heading: "relevant past context", kind: "relevant_past_context" },
  { heading: "open questions", kind: "open_questions" },
  { heading: "visual references", kind: "summary" },
]

/** JSON shape requested from LLMs that support structured outputs; rendered back to Markdown. */
export const NOTES_JSON_SCHEMA = {
  name: "meeting_notes",
  schema: {
    type: "object",
    properties: {
      sections: {
        type: "array",
        description: "Note sections in order, using the section headings the prompt asks for.",
        items: {
          type: "object",
          properties: {
            heading: { type: "string", description: "Section heading without leading #, such as Summary or Action Items." },
            body: { type: "string", description: "Section content in Markdown, including citations and frame embeds." },
          },
          required: ["heading", "body"],
          additionalProperties: false,
        },
      },
    },
    required: ["sections"],
    additionalProperties: false,
  },
} as const

/**
 * Turns a notes completion into Markdown. JSON that matches NOTES_JSON_SCHEMA becomes one
 * `## heading` per section; anything else is treated as the Markdown it already is.
 */
export function notesMarkdownFromCompletion(text: string): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return text
  }
  const sections = (parsed as { sections?: unknown })?.sections
  if (!Array.isArray(sections) || sections.length === 0) return text
  const valid = sections.every(
    (section) => typeof section?.heading === "string" && typeof section?.body === "string",
  )
  if (!valid) return text
  return sections
    .map((section: { heading: string; body: string }) => `## ${section.heading.replace(/^#+\s*/, "").trim()}\n\n${section.body.trim()}`)
    .join("\n\n")
    .concat("\n")
}

export function parseStructuredNotes(markdown: string): GeneratedNotes {
  const sections: GeneratedNotes["sections"] = []
  const lines = markdown.split("\n")
  let current: { title: string; kind: NotesSectionKind; lines: string[] } | undefined

  for (const line of lines) {
    const heading = line.match(/^#+\s+(.+)\s*$/)
    if (heading) {
      if (current) sections.push(toSection(current))
      const title = heading[1].trim()
      const kind = sectionKinds.find((item) => item.heading === title.toLowerCase())?.kind
      current = kind ? { title, kind, lines: [] } : undefined
      continue
    }

    if (current) current.lines.push(line)
  }

  if (current) sections.push(toSection(current))

  return { markdown, sections }
}

function toSection(input: { title: string; kind: NotesSectionKind; lines: string[] }): GeneratedNotes["sections"][number] {
  const content = input.lines.join("\n").trim()
  const citations = Array.from(content.matchAll(/\[(\d{2}:\d{2})\]/g)).map((match) => match[1])
  const attachments = extractAttachments(content)
  return {
    title: input.title,
    kind: input.kind,
    content,
    citations,
    attachments: attachments.length > 0 ? attachments : undefined,
  }
}

function extractAttachments(content: string): NotesVisualAttachment[] {
  const attachments: NotesVisualAttachment[] = []
  const imagePattern = /!\[([^\]]*)\]\(frames\/(f_\d{2}_\d{2}_\d{3})\.jpg\)/g

  for (const match of content.matchAll(imagePattern)) {
    attachments.push({
      frameId: match[2],
      path: `frames/${frameImageFileName(match[2])}`,
      caption: match[1].trim() || match[2],
      startMs: parseFrameTimestampMs(match[2]),
    })
  }

  for (const frameId of extractFrameIdsFromMarkdown(content)) {
    if (attachments.some((attachment) => attachment.frameId === frameId)) continue
    attachments.push({
      frameId,
      path: `frames/${frameImageFileName(frameId)}`,
      caption: frameId,
      startMs: parseFrameTimestampMs(frameId),
    })
  }

  return attachments
}

function parseFrameTimestampMs(frameId: string): number {
  const match = frameId.match(/^f_(\d{2})_(\d{2})_(\d{3})$/)
  if (!match) return 0
  const minutes = Number(match[1])
  const seconds = Number(match[2])
  const millis = Number(match[3])
  return minutes * 60_000 + seconds * 1000 + millis
}
