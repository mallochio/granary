import { describe, expect, test } from "bun:test"

import { mmrRerank } from "./mmr-rerank"

describe("mmrRerank", () => {
  test("dedupes near-duplicate content", () => {
    const ranked = mmrRerank(
      [
        { id: "1", content: "roadmap delay Q3", score: 1 },
        { id: "2", content: "roadmap delay quarter three", score: 0.95 },
        { id: "3", content: "unrelated coffee", score: 0.5 },
      ],
      { limit: 2, lambda: 0.7 },
    )
    expect(ranked).toHaveLength(2)
    expect(ranked[0]?.id).toBe("1")
    expect(new Set(ranked.map((item) => item.id)).size).toBe(2)
  })
})
