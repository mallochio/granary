export type NotesSectionKind =
  | "summary"
  | "decisions"
  | "action_items"
  | "risks"
  | "social_observations"
  | "presentation"
  | "relevant_past_context"
  | "open_questions"

export type NotesVisualAttachment = {
  frameId: string
  path: string
  caption: string
  startMs: number
}

export type NotesSection = {
  kind: NotesSectionKind
  title: string
  content: string
  citations: string[]
  attachments?: NotesVisualAttachment[]
}

export type GeneratedNotes = {
  markdown: string
  sections: NotesSection[]
}
