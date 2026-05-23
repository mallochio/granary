import type { MeetingMemoryStore, MemorySearchInput, MemorySearchResult } from "./memory-store"
import { cosineSimilarity, deserializeEmbedding, embedText } from "./local-embedding"
import { mmrRerank } from "./mmr-rerank"

export async function hybridMemorySearch(
  store: MeetingMemoryStore,
  input: MemorySearchInput,
): Promise<MemorySearchResult[]> {
  const keywordResults = await store.search({ ...input, limit: (input.limit ?? 10) * 3 })
  const queryVector = embedText(input.query)

  const scored = keywordResults.map((result) => {
    const embedding = typeof result.metadata.embedding === "string"
      ? deserializeEmbedding(result.metadata.embedding)
      : embedText(result.content)
    const vectorScore = cosineSimilarity(queryVector, embedding)
    const hybridScore = result.score * 0.6 + vectorScore * 0.4
    return { ...result, score: hybridScore, source: "hybrid" as const }
  })

  const reranked = mmrRerank(
    scored.map((item) => ({ id: item.id, content: item.content, score: item.score })),
    { limit: input.limit ?? 10 },
  )

  const byId = new Map(scored.map((item) => [item.id, item]))
  return reranked
    .map((item) => byId.get(item.id))
    .filter((item): item is MemorySearchResult => Boolean(item))
}
