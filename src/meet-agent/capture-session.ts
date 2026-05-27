import { type ChildProcess, spawn } from "node:child_process"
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
const activeProcesses = new Map<string, ChildProcess>()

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
  runCommand?: (command: string[]) => Promise<void>,
): Promise<void> {
  const command = buildCaptureCommand({
    outputPath: session.outputPath,
    platform: process.platform,
    includeVideo: session.includeVideo,
  })

  if (runCommand) {
    await runCommand(command)
  } else {
    const ffmpegArgs = [...command.slice(1), "-nostdin"]
    const child = spawn(command[0], ffmpegArgs, {
      stdio: ["ignore", "ignore", "pipe"],
      detached: true,
    })

    activeProcesses.set(session.id, child)

    let stderr = ""
    child.stderr?.on("data", (chunk) => {
      stderr += chunk.toString()
    })

    child.on("error", (err) => {
      console.error(`Failed to start capture: ${err.message}`)
    })

    child.on("exit", (code) => {
      activeProcesses.delete(session.id)
      if (code !== null && code !== 0 && code !== 255) {
        console.error(`Capture process exited with code ${code}: ${stderr}`)
      }
    })
  }
}

export async function stopCaptureSession(
  sessionId: string,
  input: { meetingPath: string; endedAt: string },
): Promise<{ capture: { title: string; startedAt: string; endedAt: string; outputPath: string } }> {
  const session = activeSessions.get(sessionId)
  if (!session) throw new Error(`capture session ${sessionId} not found`)

  const child = activeProcesses.get(sessionId)
  if (child) {
    await new Promise<void>((resolve) => {
      child.on("exit", () => resolve())
      
      const timer = setTimeout(() => {
        child.kill("SIGKILL")
        resolve()
      }, 5000)
      
      child.on("exit", () => clearTimeout(timer))
      child.kill("SIGINT")
    })
    activeProcesses.delete(sessionId)
  }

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
