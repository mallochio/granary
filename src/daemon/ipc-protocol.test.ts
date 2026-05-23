import { describe, expect, test } from "bun:test"

import { formatIpcResponse, parseIpcRequest } from "./ipc-protocol"

describe("ipc-protocol", () => {
  test("round-trips agenda request", () => {
    const req = parseIpcRequest('{"op":"agenda"}')
    expect(req?.op).toBe("agenda")
    expect(formatIpcResponse({ ok: true })).toBe('{"ok":true}\n')
  })
})
