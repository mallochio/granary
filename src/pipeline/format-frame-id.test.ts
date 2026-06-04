import { describe, expect, test } from "bun:test"

import { formatFrameId, frameImageFileName } from "./format-frame-id"

describe("formatFrameId", () => {
  test("formats stable ids from milliseconds", () => {
    expect(formatFrameId(75_250)).toBe("f_01_15_250")
    expect(frameImageFileName("f_01_15_250")).toBe("f_01_15_250.jpg")
  })
})
