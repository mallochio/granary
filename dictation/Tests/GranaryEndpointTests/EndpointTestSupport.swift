import AssemblyAI
import BlurtEngine
import Foundation
import Synchronization

@testable import GranaryEndpoint

/// Canned replies by path, and every request it was sent. No network.
final class FakeEndpointTransport: HTTPTransport, Sendable {
  static let verbatim = " um so we ship friday "

  private let responder: @Sendable (URLRequest) -> (Int, Data)
  private let sent = Mutex<[URLRequest]>([])

  var requests: [URLRequest] { sent.withLock { $0 } }

  init(_ responder: @escaping @Sendable (URLRequest) -> (Int, Data)) {
    self.responder = responder
  }

  /// A transcription endpoint answering `verbatim`, and a chat endpoint
  /// answering `chat` with `chatStatus`.
  convenience init(chat: String = "We ship Friday.", chatStatus: Int = 200) {
    self.init { request in
      if request.url?.path().hasSuffix("audio/transcriptions") == true {
        return (200, FakeEndpointTransport.json(["text": FakeEndpointTransport.verbatim]))
      }
      return (chatStatus, FakeEndpointTransport.json(["choices": [["message": ["role": "assistant", "content": chat]]]]))
    }
  }

  static func json(_ object: Any) -> Data {
    (try? JSONSerialization.data(withJSONObject: object)) ?? Data()
  }

  static func frames(bytes: Int = RecordingLimits.minPCMBytes * 4) -> AsyncStream<Data> {
    AsyncStream { continuation in
      continuation.yield(Data(repeating: 1, count: bytes))
      continuation.finish()
    }
  }

  static func bodyText(_ request: URLRequest) -> String {
    String(decoding: request.httpBody ?? Data(), as: UTF8.self)
  }

  static func formField(_ name: String, _ value: String) -> String {
    "Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n"
  }

  func data(for request: URLRequest) throws -> (Data, URLResponse) {
    sent.withLock { $0.append(request) }
    let (status, body) = responder(request)
    let url = request.url ?? URL(filePath: "/")
    guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: nil, headerFields: nil) else {
      throw URLError(.badServerResponse)
    }
    return (body, response)
  }

  func upload(
    for request: URLRequest,
    streaming _: AsyncThrowingStream<Data, any Error>,
    delegate _: (any URLSessionTaskDelegate)?
  ) throws -> (Data, URLResponse) {
    try data(for: request)
  }

  func transcriber(
    _ settings: EndpointSettings = EndpointSettings(),
    key: String? = "mistral-key",
    cleanupKey: String? = nil
  ) -> EndpointTranscriber {
    EndpointTranscriber(
      settings: { settings },
      transcriptionKey: { key },
      cleanupKey: { cleanupKey },
      transport: self
    )
  }
}
