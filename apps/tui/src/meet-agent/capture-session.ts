import { writeFile } from "node:fs/promises"
import { join } from "node:path"

export type CaptureSession = {
  id: string
  meetingId: string
  meetingPath: string
  title: string
  outputPath: string
  includeVideo: boolean
  startedAt: string
}

const activeSessions = new Map<string, CaptureSession>()

export function buildCaptureCommand(input: {
  outputPath: string
  platform: NodeJS.Platform
  includeVideo: boolean
}): string[] {
  if (input.platform === "darwin") {
    if (input.includeVideo) {
      return ["ffmpeg", "-f", "avfoundation", "-i", "1:0", "-y", input.outputPath]
    }
    return ["ffmpeg", "-f", "avfoundation", "-i", ":0", "-y", input.outputPath]
  }

  return ["ffmpeg", "-f", "pulse", "-i", "default", "-y", input.outputPath]
}

export function createCaptureSession(input: {
  meetingId: string
  meetingPath: string
  title: string
  platform: NodeJS.Platform
  includeVideo: boolean
}): CaptureSession {
  const extension = input.includeVideo ? "mp4" : "wav"
  const outputPath = join(input.meetingPath, "media", `capture.${extension}`)
  const session: CaptureSession = {
    id: `${input.meetingId}-${Date.now()}`,
    meetingId: input.meetingId,
    meetingPath: input.meetingPath,
    title: input.title,
    outputPath,
    includeVideo: input.includeVideo,
    startedAt: new Date().toISOString(),
  }
  activeSessions.set(session.id, session)
  return session
}

export function getCaptureSession(sessionId: string): CaptureSession | undefined {
  return activeSessions.get(sessionId)
}

export async function startCaptureSession(
  session: CaptureSession,
  runCommand: (command: string[]) => Promise<void>,
): Promise<void> {
  const command = buildCaptureCommand({
    outputPath: session.outputPath,
    platform: process.platform,
    includeVideo: session.includeVideo,
  })
  await runCommand(command)
}

export async function stopCaptureSession(
  sessionId: string,
  input: { meetingPath: string; endedAt: string },
): Promise<{ capture: { title: string; startedAt: string; endedAt: string; outputPath: string } }> {
  const session = activeSessions.get(sessionId)
  if (!session) throw new Error(`capture session ${sessionId} not found`)

  const capture = {
    title: session.title,
    startedAt: session.startedAt,
    endedAt: input.endedAt,
    outputPath: session.outputPath,
  }

  await writeFile(join(input.meetingPath, "capture.json"), JSON.stringify(capture, null, 2))
  activeSessions.delete(sessionId)
  return { capture }
}
