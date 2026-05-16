export type NotesSectionKind = "summary" | "decisions" | "action_items" | "risks" | "social_observations" | "relevant_past_context" | "open_questions"

export type NotesSection = {
  kind: NotesSectionKind
  title: string
  content: string
  citations: string[]
}

export type GeneratedNotes = {
  markdown: string
  sections: NotesSection[]
}
