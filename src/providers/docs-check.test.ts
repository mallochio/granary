import { describe, expect, test } from "bun:test"
import { verifyDocs } from "./docs-check"

describe("project docs", () => {
  test("docs/PROJECT_SPEC.md exists", async () => {
    await expect(verifyDocs()).resolves.toBeUndefined()
  })
})