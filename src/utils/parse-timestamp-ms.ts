export function parseTimestampMs(value?: string): number {
  if (!value) return 0
  const parts = value.split(":").map(Number)
  if (parts.length === 3) {
    const [h, m, s] = parts
    return ((h * 60 + m) * 60 + s) * 1000
  }
  if (parts.length === 2) {
    const [m, s] = parts
    return (m * 60 + s) * 1000
  }
  return Number(value) || 0
}
