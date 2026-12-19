import Foundation
import Testing

@testable import GranaryMeetings

/// Ported from Granary's TypeScript `map-mistral-transcript.test.ts`
/// (feat/context-bias-structured-notes at c3fff92), with the same cases.
@Suite("DiarizedTranscript")
struct DiarizedTranscriptTests {
  private func transcript(_ object: [String: Any]) throws -> DiarizedTranscript {
    try DiarizedTranscript(transcriptionReply: JSONSerialization.data(withJSONObject: object))
  }

  @Test("maps segments to stable speaker ids, labels and millisecond times")
  func segments() throws {
    let result = try transcript([
      "segments": [
        ["speaker_id": "speaker_0", "start": 0.0, "end": 2.5, "text": " Hello there. "],
        ["speaker_id": "speaker_1", "start": 2.5, "end": 4.0, "text": "Hi"],
        ["speaker_id": "speaker_0", "start": 4.0, "end": 5.25, "text": "Shall we start?"],
      ]
    ])

    #expect(
      result.speakers == [
        .init(id: "speaker_a", label: "Speaker 1"),
        .init(id: "speaker_b", label: "Speaker 2"),
      ])
    #expect(result.segments.map(\.speakerId) == ["speaker_a", "speaker_b", "speaker_a"])
    #expect(result.segments[1].startMs == 2500)
    #expect(result.segments[2].endMs == 5250)
    #expect(result.segments[0].id == "t_000000000_000002500_0")
    #expect(result.segments[0].text == "Hello there.")
  }

  @Test("maps diarized segments with speaker labels and second-based timestamps")
  func typeScriptCase() throws {
    let result = try transcript([
      "text": "fallback",
      "segments": [
        ["speaker_id": "speaker_0", "start": 1, "end": 2.5, "text": "Hello"],
        ["speaker_id": "speaker_1", "start": 2.6, "end": 4, "text": "Hi there"],
      ],
    ])

    #expect(
      result.segments == [
        .init(id: "t_000001000_000002500_0", speakerId: "speaker_a", startMs: 1000, endMs: 2500, text: "Hello"),
        .init(id: "t_000002600_000004000_1", speakerId: "speaker_b", startMs: 2600, endMs: 4000, text: "Hi there"),
      ])
  }

  @Test("labels Voxtral 3 speakers, which start at speaker_1, from Speaker 1")
  func voxtral3Labels() throws {
    let result = try transcript([
      "segments": [
        ["speaker_id": "speaker_2", "start": 0, "end": 1, "text": "Hi Daniel."],
        ["speaker_id": "speaker_1", "start": 1, "end": 2, "text": "Thanks for calling."],
        ["speaker_id": "speaker_2", "start": 2, "end": 3, "text": "My order is pending."],
      ]
    ])

    #expect(
      result.speakers == [
        .init(id: "speaker_a", label: "Speaker 1"),
        .init(id: "speaker_b", label: "Speaker 2"),
      ])
    #expect(result.segments.map(\.speakerId) == ["speaker_a", "speaker_b", "speaker_a"])
  }

  @Test("falls back to one speaker for a reply with text and no segments")
  func textOnly() throws {
    let result = try transcript(["text": "  Single block of speech. "])

    #expect(result.speakers == [.init(id: "speaker_a", label: "Speaker A")])
    #expect(result.segments.map(\.text) == ["Single block of speech."])
    #expect(try transcript(["text": "  "]).segments.isEmpty)
  }

  @Test("drops empty segments, keeps named speakers' names, reads numeric ids")
  func edgeCases() throws {
    let result = try transcript([
      "segments": [
        ["speaker": "Alice", "start": 0, "end": 1, "text": "  "],
        ["speaker_id": 7, "start": 1, "end": 0.5, "text": "Seven."],
      ]
    ])

    #expect(result.speakers.map(\.label) == ["Speaker Alice", "Speaker 2"])
    #expect(result.segments.count == 1)
    // An end before the start is clamped to the start.
    #expect(result.segments[0].endMs == 1000)
  }

  @Test("writes turns in Blurt's labelled shape, joining a speaker's consecutive segments")
  func labelledText() throws {
    let result = try transcript([
      "segments": [
        ["speaker_id": "speaker_1", "start": 0, "end": 1, "text": "Morning."],
        ["speaker_id": "speaker_1", "start": 1, "end": 2, "text": "Shall we?"],
        ["speaker_id": "speaker_2", "start": 2, "end": 3, "text": "Yes."],
      ]
    ])

    #expect(result.labelledText == "Speaker 1: Morning. Shall we?\n\nSpeaker 2: Yes.")
    #expect(result.plainText == "Morning. Shall we? Yes.")
    let monologue = try transcript(["segments": [["speaker_id": "speaker_1", "start": 0, "end": 1, "text": "Alone."]]])
    #expect(monologue.labelledText == "Alone.")
  }
}

/// Ported from `import-ics.test.ts` and `mistral-voxtral-transcription-provider.test.ts`.
@Suite("MeetingVocabulary")
struct MeetingVocabularyTests {
  @Test("reads calendar-app attendee lines with parameters before CN and quoted names")
  func attendeeLines() {
    let ics = [
      "BEGIN:VEVENT",
      "SUMMARY:Planning",
      "ORGANIZER;CN=Sid Mallo:mailto:sid@example.com",
      "ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=\"Doe, Jane\";X-NUM-GUESTS=0:mailto:jane@example.com",
      "ATTENDEE;ROLE=REQ-PARTICIPANT;CN=Sid Mallo:mailto:sid@example.com",
      "ATTENDEE;RSVP=TRUE:mailto:nocn@example.com",
      "END:VEVENT",
    ].joined(separator: "\r\n")

    #expect(MeetingVocabulary.attendeeNames(inCalendar: ics) == ["Sid Mallo", "Doe, Jane"])
  }

  @Test("reads the simple shape, escaped commas and folded lines")
  func simpleAndFolded() {
    let ics = "BEGIN:VEVENT\nATTENDEE;CN=Alice:mailto:a@example.com\nATTENDEE;CN=Bob\\, Jr:mailto:b@example.com\n"
      + "ATTENDEE;ROLE=REQ-PARTICIPANT;CN=Siobhán\r\n  O'Neill:mailto:s@example.com\nEND:VEVENT"

    #expect(MeetingVocabulary.attendeeNames(inCalendar: ics) == ["Alice", "Bob, Jr", "Siobhán O'Neill"])
  }

  @Test("trims and deduplicates entries, keeping the first spelling, up to 50")
  func entries() {
    #expect(
      MeetingVocabulary.entries(["Q3 Roadmap Sync", " Siobhán O'Neill ", "", "Q3 Roadmap Sync", "Alder Creek Design"])
        == ["Q3 Roadmap Sync", "Siobhán O'Neill", "Alder Creek Design"])
    #expect(MeetingVocabulary.entries((0..<80).map { "term \($0)" }).count == 50)
  }
}
