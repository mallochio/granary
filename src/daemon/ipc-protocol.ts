import type { AgendaResponse } from "./agenda"

export type IpcRequest =
  | { op: "agenda" }
  | { op: "record"; eventId?: string; title?: string }
  | { op: "skip"; eventId: string }
  | { op: "snooze"; eventId: string; minutes?: number }
  | { op: "stop" }
  | { op: "shutdown" }

export type IpcResponse =
  | { ok: true; agenda?: AgendaResponse; meetingId?: string }
  | { ok: false; error: string }

export function parseIpcRequest(line: string): IpcRequest | undefined {
  try {
    const value = JSON.parse(line) as IpcRequest
    if (value && typeof value === "object" && "op" in value) return value
  } catch {
    // ignore
  }
  return undefined
}

export function formatIpcResponse(response: IpcResponse): string {
  return `${JSON.stringify(response)}\n`
}
