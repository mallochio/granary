public import AssemblyAI
public import BlurtEngine
public import Foundation
import os

/// Dictation on any OpenAI-compatible transcription endpoint — Mistral's
/// Voxtral by default — conforming to the engine's `TranscriberProtocol` beside
/// `BlurtAssemblyAI`'s transcriber.
///
/// Blurt's AssemblyAI route returns the verbatim transcript and its cleaned-up
/// rewrite from one request. Here that takes two: `POST {base}/audio/transcriptions`
/// with the recording as a WAV file, then — only while enhanced transcripts are
/// on (`rewrite` non-nil) and a cleanup model is set — `POST {base}/chat/completions`
/// with Blurt's cleanup instruction (or the user's own, see
/// `EndpointCleanupPrompt`) and the transcript. A failed cleanup is a
/// degradation, never an error: the verbatim transcript is pasted, as Blurt does
/// when AssemblyAI's rewrite fails.
///
/// The user's key terms go to the transcription request in the form the
/// endpoint takes (`VocabularyField`). Nothing else from the press context
/// leaves the Mac except the style instructions inside the cleanup instruction.
public struct EndpointTranscriber: TranscriberProtocol {
  static let log = HostIdentity.current.logger("EndpointTranscriber")

  private let settings: @Sendable () -> EndpointSettings
  private let transcriptionKey: @Sendable () -> String?
  let cleanupKey: @Sendable () -> String?
  let transport: any HTTPTransport
  private let onKeyRejected: @Sendable (CredentialFingerprint?) -> Void

  /// Every closure is read at each request, so a change in Settings applies to
  /// the next dictation. Inject a fake `transport` to test against canned replies.
  public init(
    settings: @escaping @Sendable () -> EndpointSettings = { EndpointSettings.read() },
    transcriptionKey: @escaping @Sendable () -> String? = { EndpointKeyStore.transcription.current },
    cleanupKey: @escaping @Sendable () -> String? = { EndpointKeyStore.cleanup.current },
    transport: any HTTPTransport = URLSession.shared,
    onKeyRejected: @escaping @Sendable (CredentialFingerprint?) -> Void = { _ in
      // Nothing records the refusal unless the host asks (`APIKeyModel.rejectionRecorder()`).
    }
  ) {
    self.settings = settings
    self.onKeyRejected = onKeyRejected
    self.transcriptionKey = transcriptionKey
    self.cleanupKey = cleanupKey
    self.transport = transport
  }

  public func transcribe(
    frames: AsyncStream<Data>,
    sampleRate: Int,
    context: TranscriptionContext?,
    rewrite: RewriteMode?
  ) async throws -> DictationTranscript {
    let config = settings()
    guard let apiKey = transcriptionKey().trimmedNonEmpty() else {
      throw BlurtError.apiKeyMissing
    }
    guard let base = EndpointSettings.baseURL(config.transcriptionURL) else {
      throw EndpointError.invalidURL(config.transcriptionURL)
    }
    var pcm = Data()
    for await frame in frames {
      pcm.append(frame)
    }
    guard pcm.count >= RecordingLimits.minPCMBytes else {
      throw TranscriberError.audioTooShort
    }
    let verbatim = try await transcript(
      of: pcm,
      sampleRate: sampleRate,
      keyTerms: KeyTerms.fitted(context?.keyTerms ?? []),
      model: config.transcriptionModel,
      base: base,
      apiKey: apiKey
    )
    guard let rewrite,
      let cleaned = try await cleanedUp(verbatim, context: context, mode: rewrite, config: config, apiKey: apiKey)
    else {
      return DictationTranscript(text: verbatim)
    }
    return DictationTranscript(text: cleaned, rewrite: rewrite)
  }

  /// No warm-up: an arbitrary endpoint publishes no no-op route to pre-open a
  /// connection on, and a request to one it doesn't serve would cost more than it saves.
  public func warmUp() async {
    // Intentionally empty; see above.
  }

  func transcript(
    of pcm: Data,
    sampleRate: Int,
    keyTerms: [String],
    model: String,
    base: URL,
    apiKey: String
  ) async throws -> String {
    var form = MultipartForm()
    form.addField("model", model)
    form.addFile("file", fileName: "dictation.wav", contentType: "audio/wav", data: WAV.wrap(pcm: pcm, sampleRate: sampleRate))
    VocabularyField(for: base).add(keyTerms, to: &form)

    var request = URLRequest(url: base.appending(path: "audio/transcriptions"))
    request.httpMethod = "POST"
    request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
    request.setValue(form.contentType, forHTTPHeaderField: "Content-Type")
    request.httpBody = form.body

    let data = try await send(request, apiKey: apiKey, rejectsKey: true)
    do {
      return try JSONDecoder().decode(TranscriptionReply.self, from: data).text
        .trimmingCharacters(in: .whitespacesAndNewlines)
    } catch {
      throw EndpointError.malformedReply
    }
  }

  /// Sends `request`, returning the body of a 2xx reply. With `rejectsKey`, a
  /// 401 or 403 becomes the engine's `credentialRejected`, which routes the user
  /// to the key rather than flashing an error.
  func send(_ request: URLRequest, apiKey: String, rejectsKey: Bool) async throws -> Data {
    let (data, response) = try await transport.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if rejectsKey, status == 401 || status == 403 {
      let refused = CredentialFingerprint(apiKey)
      onKeyRejected(refused)
      throw TranscriberError.credentialRejected(refused)
    }
    guard (200..<300).contains(status) else {
      throw EndpointError.http(status: status, body: String(decoding: data.prefix(300), as: UTF8.self))
    }
    return data
  }
}

/// `{"text": "…"}`, the part of an OpenAI-compatible transcription reply this reads.
struct TranscriptionReply: Decodable {
  let text: String
}

/// How the key terms go on the wire. Mistral takes one `context_bias` field per
/// term (https://docs.mistral.ai/studio/audio/speech-to-text/bias-context-and-vocabulary);
/// OpenAI-compatible servers take a free-text `prompt`, which Whisper-style
/// models read as vocabulary to expect.
enum VocabularyField: Equatable {
  case contextBias
  case prompt

  init(for base: URL) {
    let host = base.host()?.lowercased() ?? ""
    self = host == "mistral.ai" || host.hasSuffix(".mistral.ai") ? .contextBias : .prompt
  }

  func add(_ terms: [String], to form: inout MultipartForm) {
    guard !terms.isEmpty else {
      return
    }
    switch self {
    case .contextBias:
      for term in terms {
        form.addField("context_bias", term)
      }

    case .prompt:
      form.addField("prompt", terms.joined(separator: ", "))
    }
  }
}

/// What went wrong talking to a custom endpoint. Surfaces as the engine's
/// `.sttFailed`, worded by `errorDescription`.
enum EndpointError: Error, Equatable, LocalizedError {
  case invalidURL(String)
  case http(status: Int, body: String)
  case malformedReply
  case emptyReply

  var errorDescription: String? {
    switch self {
    case .invalidURL(let text):
      "“\(text)” isn’t a valid endpoint address. Check it in Settings."

    case let .http(status, body):
      "The transcription service answered \(status): \(body)"

    case .malformedReply:
      "The transcription service sent a reply Granary couldn’t read."

    case .emptyReply:
      "The cleanup model sent an empty reply."
    }
  }
}
