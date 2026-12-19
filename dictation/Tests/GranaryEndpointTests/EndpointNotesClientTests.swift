import BlurtEngine
import Foundation
import GranaryMeetings
import Testing

@testable import GranaryEndpoint

@Suite("EndpointNotesClient")
struct EndpointNotesClientTests {
  private static func body(_ request: URLRequest) throws -> [String: Any] {
    try #require(try JSONSerialization.jsonObject(with: request.httpBody ?? Data()) as? [String: Any])
  }

  /// PR #18's OpenRouter provider test, on the endpoint client.
  @Test("asks for the notes schema as json_schema, and plain text without one")
  func structuredOutput() async throws {
    let transport = FakeEndpointTransport(chat: "## Summary\nShipped.")
    let client = EndpointNotesClient(
      settings: { EndpointSettings() },
      transcriptionKey: { "mistral-key" },
      cleanupKey: { nil },
      transport: transport
    )

    #expect(try await client.complete("Notes", jsonSchema: MeetingNotes.jsonSchema, schemaName: "meeting_notes") == "## Summary\nShipped.")
    _ = try await client.complete("Notes", jsonSchema: nil, schemaName: "meeting_notes")

    let requests = transport.requests
    #expect(requests.count == 2)
    #expect(requests[0].url?.absoluteString == "https://api.mistral.ai/v1/chat/completions")
    #expect(requests[0].value(forHTTPHeaderField: "Authorization") == "Bearer mistral-key")
    let first = try Self.body(requests[0])
    #expect(first["model"] as? String == "mistral-medium-latest")
    let format = try #require(first["response_format"] as? [String: Any])
    #expect(format["type"] as? String == "json_schema")
    let schema = try #require(format["json_schema"] as? [String: Any])
    #expect(schema["name"] as? String == "meeting_notes")
    #expect(schema["strict"] as? Bool == true)
    #expect((schema["schema"] as? [String: Any])?["required"] as? [String] == ["sections"])
    #expect(try Self.body(requests[1])["response_format"] == nil)
  }

  @Test("never sends the transcription key to another host")
  func keyStaysOnItsHost() async throws {
    let transport = FakeEndpointTransport(chat: "x")
    let client = EndpointNotesClient(
      settings: { EndpointSettings(cleanupURL: "https://openrouter.ai/api/v1") },
      transcriptionKey: { "mistral-key" },
      cleanupKey: { nil },
      transport: transport
    )

    await #expect(throws: BlurtError.self) {
      try await client.complete("Notes", jsonSchema: nil, schemaName: "meeting_notes")
    }
    #expect(transport.requests.isEmpty)
  }

  @Test("throws on a refused request so the caller can retry without the schema")
  func refusal() async throws {
    let transport = FakeEndpointTransport(chatStatus: 400)
    let client = EndpointNotesClient(settings: { EndpointSettings() }, transcriptionKey: { "k" }, cleanupKey: { nil }, transport: transport)

    await #expect(throws: EndpointError.self) {
      try await client.complete("Notes", jsonSchema: MeetingNotes.jsonSchema, schemaName: "meeting_notes")
    }
  }
}
