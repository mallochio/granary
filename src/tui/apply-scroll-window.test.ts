import { describe, expect, test } from "bun:test"

import { applyScrollWindow } from "./apply-scroll-window"

describe("applyScrollWindow", () => {
  test("returns visible slice from offset", () => {
    const lines = ["a", "b", "c", "d", "e"]
    expect(applyScrollWindow(lines, 1, 2)).toEqual(["b", "c"])
  })
})
