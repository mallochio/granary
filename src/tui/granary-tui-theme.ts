import { RGBA } from "@opentui/core"

/** Warm ledger aesthetic — amber wheat on charcoal, not generic purple gradients. */
export const GranaryTheme = {
  bg: RGBA.fromHex("#1a1612"),
  bgElevated: RGBA.fromHex("#252019"),
  bgSelected: RGBA.fromHex("#3d3228"),
  border: RGBA.fromHex("#5c4f3f"),
  borderFocus: RGBA.fromHex("#c9a227"),

  text: RGBA.fromHex("#f5efe6"),
  textMuted: RGBA.fromHex("#9a8b78"),
  textDim: RGBA.fromHex("#6e6358"),

  accent: RGBA.fromHex("#c9a227"),
  accentSoft: RGBA.fromHex("#8b7355"),

  success: RGBA.fromHex("#6b8f71"),
  warning: RGBA.fromHex("#d4845c"),
  error: RGBA.fromHex("#c45c5c"),
  info: RGBA.fromHex("#7a9eb5"),

  transcriptSpeaker: RGBA.fromHex("#e8c97a"),
  socialBadge: RGBA.fromHex("#b88862"),
  chatUser: RGBA.fromHex("#c9a227"),
  chatAssistant: RGBA.fromHex("#a8c4a0"),
} as const

export function statusColor(status: string): RGBA {
  switch (status) {
    case "ready":
    case "processed":
      return GranaryTheme.success
    case "processing":
      return GranaryTheme.warning
    case "failed":
      return GranaryTheme.error
    case "imported":
      return GranaryTheme.info
    default:
      return GranaryTheme.textMuted
  }
}

export function statusLabel(status: string): string {
  switch (status) {
    case "ready":
    case "processed":
      return "● ready"
    case "processing":
      return "◐ processing"
    case "failed":
      return "✕ failed"
    case "imported":
      return "○ imported"
    default:
      return status
  }
}
