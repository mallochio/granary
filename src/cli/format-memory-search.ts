import type { MemorySearchResult } from "../memory/memory-store"

function titleFromMetadata(result: MemorySearchResult): string {
  const title = result.metadata.meetingTitle
  return typeof title === "string" && title.length > 0 ? title : result.meetingId
}

export async function formatMemorySearchLines(results: MemorySearchResult[]): Promise<string[]> {
  return results.map((result) => `[${titleFromMetadata(result)}] (${result.kind})\n${result.content}\n`)
}
