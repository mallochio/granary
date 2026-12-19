import AssemblyAI
import BlurtEngine
import Foundation
import Testing

@testable import GranaryEndpoint

@Suite("EndpointTranscriber")
struct EndpointTranscriberTests {
  private static let terms = TranscriptionContext(appName: nil, priorText: nil, keyTerms: ["Voxtral", "Siobhán O'Neill"])

  @Test("sends the recording as WAV to Mistral, one context_bias field per key term")
  func transcriptionRequest() async throws {
    let transport = FakeEndpointTransport()

    let result = try await transport.transcriber().transcribe(
      frames: FakeEndpointTransport.frames(),
      sampleRate: 16_000,
      context: Self.terms,
      rewrite: nil
    )

    #expect(result == DictationTranscript(text: "um so we ship friday"))
    let request = try #require(transport.requests.only)
    #expect(request.url?.absoluteString == "https://api.mistral.ai/v1/audio/transcriptions")
    #expect(request.httpMethod == "POST")
    #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer mistral-key")
    let body = FakeEndpointTransport.bodyText(request)
    #expect(body.contains(FakeEndpointTransport.formField("model", "voxtral-mini-transcribe-3")))
    #expect(body.contains(FakeEndpointTransport.formField("context_bias", "Voxtral")))
    #expect(body.contains(FakeEndpointTransport.formField("context_bias", "Siobhán O'Neill")))
    #expect(!body.contains("name=\"prompt\""))
    #expect(body.contains("filename=\"dictation.wav\"\r\nContent-Type: audio/wav\r\n\r\nRIFF"))
  }

  @Test("sends key terms as a prompt to a non-Mistral endpoint")
  func promptVocabulary() async throws {
    let transport = FakeEndpointTransport()
    let settings = EndpointSettings(transcriptionURL: "https://api.openai.com/v1", transcriptionModel: "whisper-1")

    _ = try await transport.transcriber(settings).transcribe(
      frames: FakeEndpointTransport.frames(),
      sampleRate: 16_000,
      context: Self.terms,
      rewrite: nil
    )

    let body = FakeEndpointTransport.bodyText(try #require(transport.requests.only))
    #expect(body.contains(FakeEndpointTransport.formField("prompt", "Voxtral, Siobhán O'Neill")))
    #expect(!body.contains("context_bias"))
  }

  @Test("cleans up with Blurt's instruction on the same host, reusing the transcription key")
  func cleanup() async throws {
    let transport = FakeEndpointTransport()

    let result = try await transport.transcriber().transcribe(
      frames: FakeEndpointTransport.frames(),
      sampleRate: 16_000,
      context: nil,
      rewrite: .fast
    )

    #expect(result == DictationTranscript(text: "We ship Friday.", rewrite: .fast))
    #expect(transport.requests.count == 2)
    let chat = try #require(transport.requests.last)
    #expect(chat.url?.absoluteString == "https://api.mistral.ai/v1/chat/completions")
    #expect(chat.value(forHTTPHeaderField: "Authorization") == "Bearer mistral-key")
    let body = try JSONSerialization.jsonObject(with: chat.httpBody ?? Data()) as? [String: Any]
    #expect(body?["model"] as? String == "mistral-small-latest")
    let messages = try #require(body?["messages"] as? [[String: String]])
    #expect(messages.map { $0["role"] } == ["system", "user"])
    #expect(messages.first?["content"] == EndpointCleanupPrompt.defaultText(for: .fast))
    #expect(messages.last?["content"] == "um so we ship friday")
  }

  @Test("pastes the verbatim transcript with no cleanup model or with enhanced transcripts off")
  func noCleanup() async throws {
    let cases: [(cleanupModel: String, rewrite: RewriteMode?)] = [("", .smart), ("mistral-small-latest", nil)]
    for (cleanupModel, rewrite) in cases {
      let transport = FakeEndpointTransport()
      let result = try await transport.transcriber(EndpointSettings(cleanupModel: cleanupModel)).transcribe(
        frames: FakeEndpointTransport.frames(),
        sampleRate: 16_000,
        context: nil,
        rewrite: rewrite
      )
      #expect(result.text == "um so we ship friday")
      #expect(transport.requests.count == 1)
    }
  }

  @Test("falls back to the verbatim transcript when the cleanup fails")
  func failedCleanup() async throws {
    let transport = FakeEndpointTransport(chatStatus: 500)

    let result = try await transport.transcriber().transcribe(
      frames: FakeEndpointTransport.frames(),
      sampleRate: 16_000,
      context: nil,
      rewrite: .smart
    )

    #expect(result.text == "um so we ship friday")
    #expect(transport.requests.count == 2)
  }

  @Test("never sends the transcription key to another host's cleanup endpoint")
  func cleanupKeyStaysOnItsHost() async throws {
    let settings = EndpointSettings(cleanupURL: "https://openrouter.ai/api/v1", cleanupModel: "some/model")
    let withoutKey = FakeEndpointTransport()
    _ = try await withoutKey.transcriber(settings).transcribe(
      frames: FakeEndpointTransport.frames(),
      sampleRate: 16_000,
      context: nil,
      rewrite: .fast
    )
    #expect(withoutKey.requests.count == 1)

    let withKey = FakeEndpointTransport()
    let result = try await withKey.transcriber(settings, cleanupKey: "router-key").transcribe(
      frames: FakeEndpointTransport.frames(),
      sampleRate: 16_000,
      context: nil,
      rewrite: .fast
    )
    #expect(result.text == "We ship Friday.")
    let chat = try #require(withKey.requests.last)
    #expect(chat.url?.absoluteString == "https://openrouter.ai/api/v1/chat/completions")
    #expect(chat.value(forHTTPHeaderField: "Authorization") == "Bearer router-key")
  }

  @Test("reports a refused key as the engine's credentialRejected")
  func refusedKey() async {
    let transport = FakeEndpointTransport { _ in (401, Data("{}".utf8)) }

    await #expect(throws: TranscriberError.credentialRejected(CredentialFingerprint("mistral-key"))) {
      try await transport.transcriber().transcribe(
        frames: FakeEndpointTransport.frames(),
        sampleRate: 16_000,
        context: nil,
        rewrite: nil
      )
    }
  }

  @Test("drops a recording below the floor without a request")
  func tooShort() async {
    let transport = FakeEndpointTransport()

    await #expect(throws: TranscriberError.audioTooShort) {
      try await transport.transcriber().transcribe(
        frames: FakeEndpointTransport.frames(bytes: RecordingLimits.minPCMBytes - 2),
        sampleRate: 16_000,
        context: nil,
        rewrite: nil
      )
    }
    #expect(transport.requests.isEmpty)
  }

  @Test("refuses to transcribe without a key")
  func missingKey() async {
    let transport = FakeEndpointTransport()

    await #expect(throws: BlurtError.self) {
      try await transport.transcriber(key: "  ").transcribe(
        frames: FakeEndpointTransport.frames(),
        sampleRate: 16_000,
        context: nil,
        rewrite: nil
      )
    }
    #expect(transport.requests.isEmpty)
  }

  @Test("wraps the PCM in a 44-byte WAV header")
  func wavHeader() {
    let wav = WAV.wrap(pcm: Data([1, 2, 3, 4]), sampleRate: 16_000)

    #expect(wav.count == 48)
    #expect(Array(wav[4..<8]) == [40, 0, 0, 0])
    #expect(Array(wav[22..<24]) == [1, 0])
    #expect(Array(wav[24..<28]) == [0x80, 0x3E, 0, 0])
    #expect(Array(wav[28..<32]) == [0x00, 0x7D, 0, 0])
    #expect(Array(wav[34..<36]) == [16, 0])
    #expect(Array(wav[40..<44]) == [4, 0, 0, 0])
    #expect(Array(wav[44...]) == [1, 2, 3, 4])
  }
}

extension Array {
  fileprivate var only: Element? { count == 1 ? first : nil }
}
