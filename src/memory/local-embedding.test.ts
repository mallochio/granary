import { describe, expect, test } from "bun:test"

import { cosineSimilarity, embedText } from "./local-embedding"

describe("local embedding", () => {
  test("similar texts score higher than unrelated", () => {
    const a = embedText("Q3 roadmap planning delay")
    const b = embedText("roadmap Q3 schedule slip")
    const c = embedText("coffee machine repair")
    expect(cosineSimilarity(a, b)).toBeGreaterThan(cosineSimilarity(a, c))
  })
})
