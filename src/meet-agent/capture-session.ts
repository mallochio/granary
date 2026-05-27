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
export const activeProcesses = new Map<string, ChildProcess>()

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
      activeProcesses.delete(session.id)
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
  let session = activeSessions.get(sessionId)
  if (!session) {
    try {
      const granaryHome = join(input.meetingPath, "..", "..")
      const captureData = await Bun.file(join(granaryHome, "active-capture.json")).json() as {
        title: string
        startedAt: string
      }
      const hasMp4 = await Bun.file(join(input.meetingPath, "media", "capture.mp4")).exists()
      const extension = hasMp4 ? "mp4" : "wav"
      session = {
        id: sessionId,
        meetingId: sessionId.split("-").slice(0, 5).join("-"),
        meetingPath: input.meetingPath,
        title: captureData.title || "Meeting",
        outputPath: join(input.meetingPath, "media", `capture.${extension}`),
        includeVideo: hasMp4,
        startedAt: captureData.startedAt || new Date().toISOString(),
      }
    } catch {
      throw new Error(`capture session ${sessionId} not found and could not be recovered`)
    }
  }

  const child = activeProcesses.get(sessionId)
  if (child && child.exitCode === null && child.signalCode === null) {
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
  } else {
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

export function cleanupProcesses() {
  for (const child of activeProcesses.values()) {
    try {
      child.kill("SIGKILL")
    } catch {
      // ignore
    }
  }
}

process.on("exit", cleanupProcesses)
process.on("SIGINT", () => {
  cleanupProcesses()
  process.exit(130)
})
process.on("SIGTERM", () => {
  cleanupProcesses()
  process.exit(143)
})
