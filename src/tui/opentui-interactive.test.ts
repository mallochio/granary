import { describe, expect, test } from "bun:test"

import { keyEventToSessionKey } from "./opentui-interactive"

describe("keyEventToSessionKey", () => {
  test("maps navigation and letter keys", () => {
    expect(keyEventToSessionKey({ name: "return", sequence: "\r", ctrl: false, meta: false } as never)).toBe("enter")
    expect(keyEventToSessionKey({ name: "j", sequence: "j", ctrl: false, meta: false } as never)).toBe("j")
    expect(keyEventToSessionKey({ name: "up", sequence: "\u001b[A", ctrl: false, meta: false } as never)).toBe("k")
    expect(keyEventToSessionKey({ name: "c", sequence: "c", ctrl: true, meta: false } as never)).toBeNull()
  })
})
