const STOP_WORDS = new Set(["the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "is", "was", "are", "be"])

export function embedText(text: string): Map<string, number> {
  const tokens = text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token))

  const counts = new Map<string, number>()
  for (const token of tokens) {
    counts.set(token, (counts.get(token) ?? 0) + 1)
  }

  const magnitude = Math.sqrt([...counts.values()].reduce((sum, value) => sum + value * value, 0)) || 1
  for (const [token, count] of counts) {
    counts.set(token, count / magnitude)
  }
  return counts
}

export function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0
  for (const [token, value] of a) {
    dot += value * (b.get(token) ?? 0)
  }
  return dot
}

export function serializeEmbedding(vector: Map<string, number>): string {
  return JSON.stringify([...vector.entries()])
}

export function deserializeEmbedding(serialized: string): Map<string, number> {
  const entries = JSON.parse(serialized) as Array<[string, number]>
  return new Map(entries)
}
