import { cosineSimilarity, deserializeEmbedding, embedText } from "./local-embedding"
import type { MeetingMemoryStore, MemorySearchInput, MemorySearchResult } from "./memory-store"
import { mmrRerank } from "./mmr-rerank"

export async function hybridMemorySearch(
  store: MeetingMemoryStore,
  input: MemorySearchInput,
): Promise<MemorySearchResult[]> {
  const keywordResults = await store.search({ ...input, limit: (input.limit ?? 10) * 3 })
  const queryVector = embedText(input.query)
  // BM25 is unbounded while cosine is in [0, 1], so scale BM25 into [0, 1] before
  // blending; otherwise BM25 swamps the vector term and the MMR redundancy penalty.
  const maxKeywordScore = Math.max(0, ...keywordResults.map((result) => result.score))

  const scored = keywordResults.map((result) => {
    const embedding = typeof result.metadata.embedding === "string"
      ? deserializeEmbedding(result.metadata.embedding)
      : embedText(result.content)
    const vectorScore = cosineSimilarity(queryVector, embedding)
    const keywordScore = maxKeywordScore > 0 ? Math.max(0, result.score) / maxKeywordScore : 0
    const hybridScore = keywordScore * 0.6 + vectorScore * 0.4
    return { ...result, score: hybridScore, source: "hybrid" as const }
  })

  const reranked = mmrRerank(
    scored.map((item) => ({ id: item.id, content: item.content, score: item.score })),
    { limit: input.limit ?? 10 },
  )

  const byId = new Map(scored.map((item) => [item.id, item]))
  return reranked.flatMap((item) => {
    const match = byId.get(item.id)
    return match ? [match] : []
  })
}
