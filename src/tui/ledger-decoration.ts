import { dim, fg, t, type StyledText } from "@opentui/core"

import { GranaryTheme } from "./granary-tui-theme"

export function ledgerRule(width = 44): StyledText {
  const span = Math.min(Math.max(width, 12), 56)
  return dim(fg(GranaryTheme.border)("─".repeat(span)))
}

export function styleTranscriptLine(line: string): StyledText | string {
  const badgeIndex = line.search(/ \[[^\]]+\]/)
  if (badgeIndex < 0) return fg(GranaryTheme.text)(line)
  const head = line.slice(0, badgeIndex)
  const tail = line.slice(badgeIndex)
  const badgeColor = tail.includes("[!]") ? GranaryTheme.warning : GranaryTheme.socialBadge
  return t`${fg(GranaryTheme.transcriptSpeaker)(head)}${fg(badgeColor)(tail)}`
}

export function styleSocialLine(line: string): StyledText | string {
  if (line === "No social signals.") return dim(line)
  const bracket = line.indexOf("[")
  if (bracket < 0) return fg(GranaryTheme.textMuted)(line)
  return t`${fg(GranaryTheme.textDim)(line.slice(0, bracket))}${fg(GranaryTheme.socialBadge)(line.slice(bracket))}`
}
