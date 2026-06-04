import { join } from "node:path"

import type { GeneratedNotes, NotesSection } from "../domain/notes"

export type MarkdownExportFormat = "obsidian" | "notion" | "plain"

function structuredNotesPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "notes.structured.json")
}

function notesMarkdownPath(meetingPath: string): string {
  return join(meetingPath, "analysis", "notes.md")
}

function meetingJsonPath(meetingPath: string): string {
  return join(meetingPath, "meeting.json")
}

async function readMeetingTitle(meetingPath: string): Promise<string> {
  const meeting = (await Bun.file(meetingJsonPath(meetingPath)).json()) as { title?: string }
  return meeting.title ?? "Untitled meeting"
}

export async function readStructuredNotes(meetingPath: string): Promise<GeneratedNotes | undefined> {
  const path = structuredNotesPath(meetingPath)
  const file = Bun.file(path)
  if (!(await file.exists())) return undefined
  return file.json() as Promise<GeneratedNotes>
}

export async function exportMeetingAsJson(meetingPath: string): Promise<GeneratedNotes> {
  const notes = await readStructuredNotes(meetingPath)
  if (!notes) {
    throw new Error(`Missing structured notes at ${structuredNotesPath(meetingPath)}`)
  }
  return notes
}

export async function exportMeetingAsMarkdown(
  meetingPath: string,
  format: MarkdownExportFormat,
): Promise<string> {
  const title = await readMeetingTitle(meetingPath)
  const structured = await readStructuredNotes(meetingPath)

  if (!structured) {
    const notesMd = await Bun.file(notesMarkdownPath(meetingPath)).text().catch(() => "")
    return formatFallbackMarkdown(title, rewriteFramePathsForExport(notesMd), format)
  }

  const exportNotes = {
    ...structured,
    markdown: rewriteFramePathsForExport(structured.markdown),
    sections: structured.sections.map((section) => ({
      ...section,
      content: rewriteFramePathsForExport(section.content),
      attachments: section.attachments?.map((attachment) => ({
        ...attachment,
        path: rewriteFramePath(attachment.path),
      })),
    })),
  }

  switch (format) {
    case "obsidian":
      return formatObsidianMarkdown(title, exportNotes)
    case "notion":
      return formatNotionMarkdown(title, exportNotes)
    default:
      return formatPlainMarkdown(title, exportNotes)
  }
}

function rewriteFramePathsForExport(markdown: string): string {
  return markdown.replace(/\(frames\//g, "(analysis/frames/")
}

function rewriteFramePath(path: string): string {
  return path.startsWith("frames/") ? path.replace(/^frames\//, "analysis/frames/") : path
}

function formatFallbackMarkdown(title: string, notesMd: string, format: MarkdownExportFormat): string {
  const body = notesMd.trim()
  if (format === "obsidian") {
    return [
      "---",
      `title: ${yamlQuote(title)}`,
      "tags:",
      "  - granary/meeting",
      "---",
      "",
      `# ${title}`,
      "",
      body,
      "",
      "#granary/meeting",
    ].join("\n")
  }

  if (format === "notion") {
    const lines = body.split("\n")
    const callout = lines.length > 0 ? lines.map((line) => (line ? `> ${line}` : ">")).join("\n") : "> (no notes)"
    return [`# ${title}`, "", "> **Notes**", callout].join("\n")
  }

  return body ? `# ${title}\n\n${body}\n` : `# ${title}\n`
}

function formatPlainMarkdown(title: string, notes: GeneratedNotes): string {
  if (notes.sections.length === 0) {
    const body = notes.markdown.trim()
    return body ? `# ${title}\n\n${body}\n` : `# ${title}\n`
  }

  const sections = notes.sections
    .map((section) => `## ${section.title}\n${section.content.trim()}`)
    .join("\n\n")
  return `# ${title}\n\n${sections}\n`
}

function formatObsidianMarkdown(title: string, notes: GeneratedNotes): string {
  const tags = ["granary/meeting", ...notes.sections.map((section) => `granary/${section.kind}`)]
  const frontmatter = [
    "---",
    `title: ${yamlQuote(title)}`,
    "tags:",
    ...tags.map((tag) => `  - ${tag}`),
    "---",
    "",
  ].join("\n")

  const body = notes.sections.length > 0
    ? notes.sections.map((section) => formatObsidianSection(section)).join("\n\n")
    : notes.markdown.trim()

  return `${frontmatter}# ${title}\n\n${body}\n\n${tags.map((tag) => `#${tag}`).join(" ")}\n`
}

function formatObsidianSection(section: NotesSection): string {
  const content = section.content.replace(/\[(\d{2}:\d{2})\]/g, "[[granary/$1|$1]]")
  return `## ${section.title}\n${content.trim()}`
}

function formatNotionMarkdown(title: string, notes: GeneratedNotes): string {
  if (notes.sections.length === 0) {
    const body = notes.markdown.trim()
    const callout = body.split("\n").map((line) => (line ? `> ${line}` : ">")).join("\n")
    return [`# ${title}`, "", "> **Notes**", callout].join("\n")
  }

  const sections = notes.sections.map((section) => formatNotionSection(section)).join("\n\n")
  return `# ${title}\n\n${sections}\n`
}

function formatNotionSection(section: NotesSection): string {
  const icon = notionIconForSection(section.kind)
  const lines = section.content.trim().split("\n")
  const callout = lines.length > 0 ? lines.map((line) => (line ? `> ${line}` : ">")).join("\n") : "> (empty)"
  return `> ${icon} **${section.title}**\n${callout}`
}

function notionIconForSection(kind: NotesSection["kind"]): string {
  switch (kind) {
    case "summary":
      return "💡"
    case "decisions":
      return "✅"
    case "action_items":
      return "📌"
    case "risks":
      return "⚠️"
    case "social_observations":
      return "👥"
    case "relevant_past_context":
      return "🗂️"
    case "open_questions":
      return "❓"
  }
}

function yamlQuote(value: string): string {
  if (/[:#\n"'\\]/.test(value)) {
    return JSON.stringify(value)
  }
  return value
}
