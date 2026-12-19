public import AssemblyAI
public import BlurtEngine
public import Foundation

/// Meeting notes from the cleanup endpoint's `chat/completions`, with the notes
/// model. Asked with a JSON schema, it sends OpenAI's structured-output shape,
/// `response_format: {type: "json_schema", json_schema: {name, strict, schema}}`,
/// which Mistral takes too
/// (https://docs.mistral.ai/capabilities/structured-output/custom_structured_output/).
public struct EndpointNotesClient: Sendable {
  private let settings: @Sendable () -> EndpointSettings
  private let transcriptionKey: @Sendable () -> String?
  private let cleanupKey: @Sendable () -> String?
  private let transport: any HTTPTransport

  public init(
    settings: @escaping @Sendable () -> EndpointSettings = { EndpointSettings.read() },
    transcriptionKey: @escaping @Sendable () -> String? = { EndpointKeyStore.transcription.current },
    cleanupKey: @escaping @Sendable () -> String? = { EndpointKeyStore.cleanup.current },
    transport: any HTTPTransport = URLSession.shared
  ) {
    self.settings = settings
    self.transcriptionKey = transcriptionKey
    self.cleanupKey = cleanupKey
    self.transport = transport
  }

  /// The model's reply to `prompt`, in `jsonSchema`'s shape when one is given
  /// (named `schemaName`).
  public func complete(_ prompt: String, jsonSchema: [String: any Sendable]?, schemaName: String) async throws -> String {
    let config = settings()
    guard let base = EndpointSettings.baseURL(config.cleanupURL) else {
      throw EndpointError.invalidURL(config.cleanupURL)
    }
    guard
      let key = cleanupKey().trimmedNonEmpty()
        ?? transcriptionKey().trimmedNonEmpty().flatMap({
          EndpointTranscriber.sharedKey($0, transcriptionURL: config.transcriptionURL, cleanupURL: base)
        })
    else {
      throw BlurtError.apiKeyMissing
    }
    var body: [String: Any] = [
      "model": config.notesModel,
      "temperature": 0.2,
      "messages": [["role": "user", "content": prompt]],
    ]
    if let jsonSchema {
      body["response_format"] = [
        "type": "json_schema",
        "json_schema": ["name": schemaName, "strict": true, "schema": jsonSchema as [String: Any]] as [String: Any],
      ] as [String: Any]
    }
    var request = URLRequest(url: base.appending(path: "chat/completions"))
    request.httpMethod = "POST"
    request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.timeoutInterval = 5 * 60
    request.httpBody = try JSONSerialization.data(withJSONObject: body)

    let (data, response) = try await transport.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    guard (200..<300).contains(status) else {
      throw EndpointError.http(status: status, body: String(decoding: data.prefix(300), as: UTF8.self))
    }
    guard let text = try JSONDecoder().decode(ChatReplyBody.self, from: data).choices.first?.message.content.trimmedNonEmpty()
    else {
      throw EndpointError.emptyReply
    }
    return text
  }
}
