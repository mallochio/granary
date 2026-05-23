import type { GeneratedNotes, NotesSectionKind } from "../domain/notes"

const sectionKinds: Array<{ heading: string; kind: NotesSectionKind }> = [
  { heading: "summary", kind: "summary" },
  { heading: "decisions", kind: "decisions" },
  { heading: "action items", kind: "action_items" },
  { heading: "risks", kind: "risks" },
  { heading: "risks & blockers", kind: "risks" },
  { heading: "social & engagement observations", kind: "social_observations" },
  { heading: "relevant past context", kind: "relevant_past_context" },
  { heading: "open questions", kind: "open_questions" },
]

export function parseStructuredNotes(markdown: string): GeneratedNotes {
  const sections: GeneratedNotes["sections"] = []
  const lines = markdown.split("\n")
  let current: { title: string; kind: NotesSectionKind; lines: string[] } | undefined

  for (const line of lines) {
    const heading = line.match(/^#+\s+(.+)\s*$/)
    if (heading) {
      if (current) sections.push(toSection(current))
      const title = heading[1].trim()
      const kind = sectionKinds.find(item => item.heading === title.toLowerCase())?.kind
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
  const citations = Array.from(content.matchAll(/\[(\d{2}:\d{2})\]/g)).map(match => match[1])
  return {
    title: input.title,
    kind: input.kind,
    content,
    citations,
  }
}
