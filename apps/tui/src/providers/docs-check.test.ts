import { describe, test, expect } from "bun:test"
import { verifyDocs } from "./docs-check"

describe("provider docs", () => {
  test("docs/provider-setup.md exists", () => {
    expect(() => verifyDocs()).not.toThrow()
  })
})