import { describe, expect, test } from "bun:test"

import { mapMistralTranscriptionToSpeakerTranscript } from "./map-mistral-transcript"

describe("mapMistralTranscriptionToSpeakerTranscript", () => {
  test("maps diarized segments with speaker labels and second-based timestamps", () => {
    const result = mapMistralTranscriptionToSpeakerTranscript({
      text: "fallback",
      segments: [
        { speaker_id: "speaker_0", start: 1, end: 2.5, text: "Hello" },
        { speaker_id: "speaker_1", start: 2.6, end: 4, text: "Hi there" },
      ],
    })

    expect(result.speakers).toEqual([
      { id: "speaker_a", label: "Speaker 1", source: "diarization" },
      { id: "speaker_b", label: "Speaker 2", source: "diarization" },
    ])
    expect(result.segments).toEqual([
      {
        id: "t_000001000_000002500_0",
        speakerId: "speaker_a",
        startMs: 1000,
        endMs: 2500,
        text: "Hello",
      },
      {
        id: "t_000002600_000004000_1",
        speakerId: "speaker_b",
        startMs: 2600,
        endMs: 4000,
        text: "Hi there",
      },
    ])
  })

  test("falls back to full text when no segments are returned", () => {
    const result = mapMistralTranscriptionToSpeakerTranscript({
      text: "Single block of speech.",
      segments: [],
    })

    expect(result.speakers).toEqual([{ id: "speaker_a", label: "Speaker A", source: "diarization" }])
    expect(result.segments[0].text).toBe("Single block of speech.")
  })

  test("labels Voxtral 3 speakers, which start at speaker_1, from Speaker 1", () => {
    const result = mapMistralTranscriptionToSpeakerTranscript({
      segments: [
        { speaker_id: "speaker_2", start: 0, end: 1, text: "Hi Daniel." },
        { speaker_id: "speaker_1", start: 1, end: 2, text: "Thanks for calling." },
        { speaker_id: "speaker_2", start: 2, end: 3, text: "My order is pending." },
      ],
    })

    expect(result.speakers).toEqual([
      { id: "speaker_a", label: "Speaker 1", source: "diarization" },
      { id: "speaker_b", label: "Speaker 2", source: "diarization" },
    ])
    expect(result.segments.map((segment) => segment.speakerId)).toEqual(["speaker_a", "speaker_b", "speaker_a"])
  })
})
