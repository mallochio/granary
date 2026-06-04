import { describe, expect, test } from "bun:test"

import {
  buildExtractAudioCommand,
  buildExtractJpegFrameAtCommand,
  buildSampleVideoFrameAtCommand,
  buildSampleVideoFramesCommand,
  buildSpeakerClipCommand,
} from "./ffmpeg"

describe("ffmpeg command builders", () => {
  test("builds a normalized wav extraction command", () => {
    expect(buildExtractAudioCommand("input.mp4", "audio.wav")).toEqual([
      "ffmpeg", "-y", "-i", "input.mp4", "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", "audio.wav",
    ])
  })

  test("builds a compressed single speaker clip command", () => {
    expect(buildSpeakerClipCommand({ inputPath: "meeting.mp4", outputPath: "clip.mp4", startMs: 12000, endMs: 21500 })).toEqual([
      "ffmpeg", "-y", "-ss", "12.000", "-to", "21.500", "-i", "meeting.mp4", "-vf", "scale='min(1280,iw)':-2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-c:a", "aac", "-b:a", "96k", "clip.mp4",
    ])
  })

  test("builds a frame sampling command", () => {
    expect(buildSampleVideoFramesCommand({
      inputPath: "meeting.mp4",
      outputPattern: "frames/frame_%04d.ppm",
      fps: 1,
      maxFrames: 12,
    })).toEqual(["ffmpeg", "-y", "-i", "meeting.mp4", "-vf", "fps=1", "-frames:v", "12", "-pix_fmt", "rgb24", "frames/frame_%04d.ppm"])
  })

  test("builds a timestamped frame sampling command", () => {
    expect(buildSampleVideoFrameAtCommand({
      inputPath: "meeting.mp4",
      outputPath: "frames/frame_0001.ppm",
      timestampMs: 12500,
    })).toEqual(["ffmpeg", "-y", "-ss", "12.500", "-i", "meeting.mp4", "-frames:v", "1", "-pix_fmt", "rgb24", "frames/frame_0001.ppm"])
  })

  test("builds a jpeg frame extraction command", () => {
    expect(buildExtractJpegFrameAtCommand({
      inputPath: "meeting.mp4",
      outputPath: "frames/frame.jpg",
      timestampMs: 12500,
    })).toEqual(["ffmpeg", "-y", "-ss", "12.500", "-i", "meeting.mp4", "-frames:v", "1", "-q:v", "2", "frames/frame.jpg"])
  })

  test("builds a cropped speaker clip command", () => {
    expect(buildSpeakerClipCommand({
      inputPath: "meeting.mp4",
      outputPath: "clip.mp4",
      startMs: 12000,
      endMs: 21500,
      crop: { x: 10, y: 20, width: 300, height: 200 },
    })).toContain("crop=300:200:10:20,scale='min(1280,iw)':-2")
  })
})
