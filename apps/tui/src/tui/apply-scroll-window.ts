export function applyScrollWindow(lines: string[], scrollOffset: number, visibleCount: number): string[] {
  const start = Math.max(0, scrollOffset)
  return lines.slice(start, start + visibleCount)
}
