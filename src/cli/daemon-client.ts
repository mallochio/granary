import { connect } from "node:net"

import type { AgendaResponse } from "../daemon/agenda"
import { daemonSocketPath } from "../daemon/daemon-state"
import type { IpcRequest, IpcResponse } from "../daemon/ipc-protocol"

export async function daemonRequest(
  granaryHome: string,
  request: IpcRequest,
  timeoutMs = 5000,
): Promise<IpcResponse> {
  const socketPath = daemonSocketPath(granaryHome)
  return new Promise((resolve, reject) => {
    const socket = connect(socketPath)
    let buffer = ""
    const timer = setTimeout(() => {
      socket.destroy()
      reject(new Error("daemon request timed out"))
    }, timeoutMs)

    socket.on("connect", () => {
      socket.write(`${JSON.stringify(request)}\n`)
    })
    socket.on("data", (chunk) => {
      buffer += chunk.toString()
      const index = buffer.indexOf("\n")
      if (index < 0) return
      const line = buffer.slice(0, index).trim()
      clearTimeout(timer)
      socket.end()
      try {
        resolve(JSON.parse(line) as IpcResponse)
      } catch {
        reject(new Error("invalid daemon response"))
      }
    })
    socket.on("error", (err) => {
      clearTimeout(timer)
      reject(err)
    })
  })
}

export async function fetchAgenda(granaryHome: string): Promise<AgendaResponse | undefined> {
  const response = await daemonRequest(granaryHome, { op: "agenda" }).catch(() => undefined)
  if (!response?.ok) return undefined
  return response.agenda
}

export function isDaemonConnectionError(err: unknown): boolean {
  if (!(err instanceof Error)) return false
  const code = (err as NodeJS.ErrnoException).code
  return code === "ENOENT" || code === "ECONNREFUSED"
}
