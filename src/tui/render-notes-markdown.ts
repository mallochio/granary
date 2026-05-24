import { type StyledText, bold, fg, t } from "@opentui/core"

import { GranaryTheme } from "./granary-tui-theme"
import { ledgerRule } from "./ledger-decoration"
import type { RichLine } from "./rich-line"

export function renderNotesMarkdownLines(markdown: string): RichLine[] {
  const lines: RichLine[] = []
  for (const raw of markdown.split("\n")) {
    lines.push(parseMarkdownLine(raw))
  }
  return lines
}

function parseMarkdownLine(raw: string): RichLine {
  const line = raw.trimEnd()
  const trimmed = line.trim()

  if (!trimmed) return { text: "" }

  if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
    return { kind: "muted", text: ledgerRule() }
  }

  if (trimmed.startsWith("### ")) {
    return {
      kind: "heading",
      text: t`${bold(fg(GranaryTheme.accentSoft)(trimmed.slice(4)))}`,
    }
  }

  if (trimmed.startsWith("## ")) {
    return {
      kind: "heading",
      text: t`${bold(fg(GranaryTheme.accent)(trimmed.slice(3)))}`,
    }
  }

  if (trimmed.startsWith("# ")) {
    return {
      kind: "heading",
      text: t`${bold(fg(GranaryTheme.accent)(trimmed.slice(2)))}`,
    }
  }

  if (trimmed.startsWith("> ")) {
    return {
      kind: "quote",
      text: t`${fg(GranaryTheme.textDim)("│ ")}${renderInlineStyled(trimmed.slice(2))}`,
    }
  }

  const numbered = trimmed.match(/^(\d+)\.\s+(.*)$/)
  if (numbered?.[2]) {
    const accentNum = fg(GranaryTheme.accent)(`${numbered[1]}.`)
    return {
      kind: "body",
      text: t`${accentNum} ${renderInlineStyled(numbered[2])}`,
    }
  }

  if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
    return {
      kind: "body",
      text: t`${fg(GranaryTheme.accent)("▸")} ${renderInlineStyled(trimmed.slice(2))}`,
    }
  }

  return { kind: "quote", text: renderInlineStyled(trimmed) }
}

function renderInlineStyled(text: string): StyledText | string {
  if (!text.includes("**") && !text.includes("`")) {
    return fg(GranaryTheme.text)(text)
  }
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean)
  const chunks: Array<string | StyledText> = []
  for (const part of parts) {
    if (part.startsWith("**") && part.endsWith("**")) {
      chunks.push(bold(fg(GranaryTheme.text)(part.slice(2, -2))))
      continue
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      chunks.push(fg(GranaryTheme.accentSoft)(part.slice(1, -1)))
      continue
    }
    if (part) chunks.push(fg(GranaryTheme.text)(part))
  }
  const first = chunks[0]
  return chunks.length === 1 && first !== undefined ? first : t`${chunks}`
}
