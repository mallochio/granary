import { cosineSimilarity, embedText } from "./local-embedding"

export type MmrCandidate = {
  id: string
  content: string
  score: number
}

export function mmrRerank(
  candidates: MmrCandidate[],
  options: { limit: number; lambda?: number },
): MmrCandidate[] {
  const lambda = options.lambda ?? 0.7
  const vectors = candidates.map((candidate) => ({
    candidate,
    vector: embedText(candidate.content),
  }))

  const selected: typeof vectors = []
  const remaining = [...vectors]

  while (selected.length < options.limit && remaining.length > 0) {
    let bestIndex = 0
    let bestScore = Number.NEGATIVE_INFINITY

    for (let index = 0; index < remaining.length; index++) {
      const item = remaining[index]
      const relevance = item.candidate.score
      const redundancy = selected.length === 0
        ? 0
        : Math.max(...selected.map((picked) => cosineSimilarity(item.vector, picked.vector)))
      const mmr = lambda * relevance - (1 - lambda) * redundancy
      if (mmr > bestScore) {
        bestScore = mmr
        bestIndex = index
      }
    }

    selected.push(remaining[bestIndex])
    remaining.splice(bestIndex, 1)
  }

  return selected.map((item) => item.candidate)
}
