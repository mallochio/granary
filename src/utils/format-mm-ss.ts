/** Formats milliseconds as `MM:SS` for logs, prompts, and UI. */
export function formatMmSs(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`
}
