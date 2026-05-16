import { describe, expect, test } from "bun:test"

import { createFfmpegRecordingProvider } from "./ffmpeg-recorder"

describe("FfmpegRecordingProvider", () => {
  test("listDevices parses avfoundation output", async () => {
    let executedCommand = ""
    const provider = createFfmpegRecordingProvider({
      osPlatform: "darwin",
      runCommand: async (cmd) => {
        executedCommand = cmd.join(" ")
        return {
          exitCode: 1, // avfoundation -list_devices returns 1
          stderr: `
[AVFoundation indev @ 0x123] AVFoundation video devices:
[AVFoundation indev @ 0x123] [0] FaceTime HD Camera
[AVFoundation indev @ 0x123] AVFoundation audio devices:
[AVFoundation indev @ 0x123] [0] Built-in Microphone
[AVFoundation indev @ 0x123] [1] External Microphone
          `
        }
      }
    })

    const devices = await provider.listDevices()

    expect(executedCommand).toContain("-f avfoundation -list_devices true -i")
    expect(devices).toEqual([
      { id: "0", label: "FaceTime HD Camera", kind: "video" },
      { id: "0", label: "Built-in Microphone", kind: "audio" },
      { id: "1", label: "External Microphone", kind: "audio" }
    ])
  })

  test("startRecording builds audio capture command", async () => {
    let executedCommand: string[] = []
    let killed = false

    const provider = createFfmpegRecordingProvider({
      osPlatform: "darwin",
      runCommand: async (cmd) => {
        executedCommand = cmd
        return { exitCode: 0, stderr: "" }
      },
      spawnCommand: (cmd) => {
        executedCommand = cmd
        return {
          wait: async () => {},
          kill: () => { killed = true }
        }
      }
    })

    const { session, stop } = await provider.startRecording({
      meetingId: "m1",
      meetingPath: "/tmp/meetings/m1",
      title: "My Meeting",
      audioDeviceId: "0" // 0 is usually default mic
    })

    expect(session.meetingId).toBe("m1")
    expect(session.outputPath).toContain("original.wav")
    expect(executedCommand).toEqual([
      "ffmpeg", "-y",
      "-f", "avfoundation",
      "-i", ":0", // video:audio (no video, audio 0)
      "-c:a", "pcm_s16le",
      "-ar", "16000",
      "-ac", "1",
      "/tmp/meetings/m1/media/original.wav"
    ])

    stop()
    expect(killed).toBe(true)
  })
})
