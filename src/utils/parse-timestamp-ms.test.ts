import { describe, expect, test } from "bun:test"

import { parseTimestampMs } from "./parse-timestamp-ms"

describe("parseTimestampMs", () => {
  test("parses hh:mm:ss", () => {
    expect(parseTimestampMs("00:13:42")).toBe(822_000)
  })

  test("parses mm:ss", () => {
    expect(parseTimestampMs("13:42")).toBe(822_000)
  })

  test("parses raw milliseconds", () => {
    expect(parseTimestampMs("5000")).toBe(5000)
  })

  test("returns 0 for empty input", () => {
    expect(parseTimestampMs()).toBe(0)
    expect(parseTimestampMs("")).toBe(0)
  })
})
