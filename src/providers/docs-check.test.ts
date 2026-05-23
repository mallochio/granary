import { describe, test, expect } from "bun:test"
import { verifyDocs } from "./docs-check"

describe("project docs", () => {
  test("docs/PROJECT_SPEC.md exists", async () => {
    await expect(verifyDocs()).resolves.toBeUndefined()
  })
})