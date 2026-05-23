import { describe, expect, test } from "bun:test"

import { screenAtTabIndex, tabIndexForScreen } from "./rich-tui-view"

describe("rich tab helpers", () => {
  test("maps screen indices", () => {
    expect(screenAtTabIndex(0)).toBe("overview")
    expect(screenAtTabIndex(4)).toBe("chat")
    expect(tabIndexForScreen("notes")).toBe(3)
  })
})
