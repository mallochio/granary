import { join } from "node:path"
import { mkdir } from "node:fs/promises"
import type { RecordingDevice, RecordingProvider, StartRecordingInput } from "./recording-provider"

export function createFfmpegRecordingProvider(input: {
  osPlatform: NodeJS.Platform
  runCommand(command: string[]): Promise<{ exitCode: number; stderr: string }>
  spawnCommand?(command: string[]): { wait(): Promise<void>; kill(): void }
}): RecordingProvider {
  return {
    async listDevices() {
      if (input.osPlatform !== "darwin") {
        return [] // Stub for non-macOS right now
      }

      const res = await input.runCommand(["ffmpeg", "-f", "avfoundation", "-list_devices", "true", "-i", ""])
      const lines = res.stderr.split("\n")
      const devices: RecordingDevice[] = []
      
      let currentKind: "audio" | "video" | null = null
      
      for (const line of lines) {
        if (line.includes("AVFoundation video devices:")) {
          currentKind = "video"
          continue
        }
        if (line.includes("AVFoundation audio devices:")) {
          currentKind = "audio"
          continue
        }

        const match = line.match(/\[(\d+)\]\s+(.+)$/)
        if (match && currentKind) {
          devices.push({
            id: match[1],
            label: match[2].trim(),
            kind: currentKind,
          })
        }
      }

      return devices
    },

    async startRecording(args: StartRecordingInput) {
      const mediaDir = join(args.meetingPath, "media")
      await mkdir(mediaDir, { recursive: true }).catch(() => {})
      const outputPath = join(mediaDir, "original.wav")

      const audioInput = args.audioDeviceId ?? "0"
      
      let cmd: string[] = []
      if (input.osPlatform === "darwin") {
        cmd = [
          "ffmpeg", "-y",
          "-f", "avfoundation",
          "-i", `:${audioInput}`,
          "-c:a", "pcm_s16le",
          "-ar", "16000",
          "-ac", "1",
          outputPath
        ]
      } else {
        throw new Error(`Recording not yet implemented for platform: ${input.osPlatform}`)
      }

      if (!input.spawnCommand) {
        throw new Error("Cannot record without a valid spawnCommand implementation.")
      }
      const proc = input.spawnCommand(cmd)

      return {
        session: {
          meetingId: args.meetingId,
          title: args.title,
          outputPath,
          startedAt: new Date().toISOString()
        },
        wait: proc.wait,
        stop: proc.kill
      }
    }
  }
}
