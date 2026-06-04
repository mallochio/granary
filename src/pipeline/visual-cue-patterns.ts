/** Transcript phrases that suggest on-screen content (slides, charts, screen share). */
export const VISUAL_CUE_PATTERNS: RegExp[] = [
  /\bas you can see\b/i,
  /\bthis slide\b/i,
  /\bon the screen\b/i,
  /\blet me share\b/i,
  /\bthe chart shows\b/i,
  /\blooking at\b/i,
  /\bshared my screen\b/i,
  /\bpresentation\b/i,
  /\bwalk you through\b/i,
  /\bthe chart\b/i,
  /\bdiagram\b/i,
  /\bspreadsheet\b/i,
  /\bwhiteboard\b/i,
]

export function transcriptHasVisualCue(text: string): boolean {
  return VISUAL_CUE_PATTERNS.some((pattern) => pattern.test(text))
}
