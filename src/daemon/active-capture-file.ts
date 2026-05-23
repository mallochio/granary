import { join } from "node:path"

export type ActiveCapture = {
  meetingId: string
  sessionId: string
  title: string
  eventId?: string
  startedAt: string
}

export function activeCapturePath(granaryHome: string): string {
  return join(granaryHome, "active-capture.json")
}

export async function readActiveCapture(granaryHome: string): Promise<ActiveCapture | undefined> {
  try {
    return await Bun.file(activeCapturePath(granaryHome)).json() as ActiveCapture
  } catch {
    return undefined
  }
}

export async function writeActiveCapture(granaryHome: string, capture: ActiveCapture): Promise<void> {
  await Bun.write(activeCapturePath(granaryHome), JSON.stringify(capture, null, 2))
}

export async function clearActiveCapture(granaryHome: string): Promise<void> {
  try {
    await Bun.write(activeCapturePath(granaryHome), "")
  } catch {
    // ignore
  }
}
