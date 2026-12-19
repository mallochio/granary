import { describe, expect, test } from "bun:test"

import { buildExtractAudioCommand } from "./ffmpeg"

describe("ffmpeg command builders", () => {
  test("builds a normalized wav extraction command", () => {
    expect(buildExtractAudioCommand("input.mp4", "audio.wav")).toEqual([
      "ffmpeg", "-y", "-i", "input.mp4", "-vn", "-acodec", "pcm_s16le", "-ar", "16000", "-ac", "1", "audio.wav",
    ])
  })
})
