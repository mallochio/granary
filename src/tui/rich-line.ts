import type { StyledText } from "@opentui/core"

export type RichLine = { text: StyledText | string; kind?: "heading" | "body" | "muted" | "quote" }
