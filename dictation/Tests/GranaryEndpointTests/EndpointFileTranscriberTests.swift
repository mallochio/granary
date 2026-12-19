import BlurtEngine
import Foundation
import GranaryMeetings
import Synchronization
import Testing

@testable import GranaryEndpoint

@Suite("EndpointFileTranscriber")
struct EndpointFileTranscriberTests {
  private static let reply = FakeEndpointTransport.json([
    "text": "Morning. Morning, shall we?",
    "segments": [
      ["speaker_id": "speaker_1", "start": 0.0, "end": 1.0, "text": "Morning."],
      ["speaker_id": "speaker_2", "start": 1.0, "end": 2.5, "text": "Morning, shall we?"],
    ],
  ])

  private static func recording() throws -> URL {
    let url = FileManager.default.temporaryDirectory.appending(path: "meeting-\(UUID().uuidString).m4a")
    try Data("not really audio".utf8).write(to: url)
    return url
  }

  @Test("uploads the file to Mistral with diarization and the meeting's vocabulary")
  func diarizedRequest() async throws {
    let transport = FakeEndpointTransport { _ in (200, Self.reply) }
    let url = try Self.recording()
    defer { try? FileManager.default.removeItem(at: url) }
    let heard = Mutex<[DiarizedTranscript]>([])
    let transcriber = EndpointFileTranscriber(
      settings: { EndpointSettings() },
      apiKey: { "mistral-key" },
      vocabulary: { _ in ["Q3 Roadmap Sync", "Doe, Jane", " Q3 Roadmap Sync "] },
      onTranscript: { _, transcript in heard.withLock { $0.append(transcript) } },
      transport: transport
    )

    let result = try await transcriber.transcribe(fileAt: url) { _ in }

    #expect(result.text == "Speaker 1: Morning.\n\nSpeaker 2: Morning, shall we?")
    #expect(result.plainText == "Morning. Morning, shall we?")
    #expect(heard.withLock { $0.first?.segments.count } == 2)
    #expect(transport.requests.count == 1)
    let request = try #require(transport.requests.first)
    #expect(request.url?.absoluteString == "https://api.mistral.ai/v1/audio/transcriptions")
    let body = FakeEndpointTransport.bodyText(request)
    #expect(body.contains(FakeEndpointTransport.formField("diarize", "true")))
    #expect(body.contains(FakeEndpointTransport.formField("timestamp_granularities", "segment")))
    #expect(body.contains(FakeEndpointTransport.formField("context_bias", "Doe, Jane")))
    #expect(body.components(separatedBy: "name=\"context_bias\"").count == 3)
    #expect(body.contains("filename=\"\(url.lastPathComponent)\"\r\nContent-Type: audio/mp4\r\n\r\nnot really audio"))
  }

  @Test("sends no diarization fields to a non-Mistral endpoint")
  func otherEndpoint() async throws {
    let transport = FakeEndpointTransport { _ in (200, FakeEndpointTransport.json(["text": "Hello."])) }
    let url = try Self.recording()
    defer { try? FileManager.default.removeItem(at: url) }
    let transcriber = EndpointFileTranscriber(
      settings: { EndpointSettings(transcriptionURL: "https://api.openai.com/v1", transcriptionModel: "whisper-1") },
      apiKey: { "key" },
      transport: transport
    )

    let result = try await transcriber.transcribe(fileAt: url) { _ in }

    #expect(result.text == "Hello.")
    let body = FakeEndpointTransport.bodyText(try #require(transport.requests.first))
    #expect(!body.contains("diarize"))
  }

  @Test("turns a refused key into the engine's credentialRejected")
  func refusedKey() async throws {
    let transport = FakeEndpointTransport { _ in (401, Data()) }
    let url = try Self.recording()
    defer { try? FileManager.default.removeItem(at: url) }
    let transcriber = EndpointFileTranscriber(settings: { EndpointSettings() }, apiKey: { "bad" }, transport: transport)

    await #expect(throws: TranscriberError.credentialRejected(CredentialFingerprint("bad"))) {
      try await transcriber.transcribe(fileAt: url) { _ in }
    }
  }
}
