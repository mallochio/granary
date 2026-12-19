public import AssemblyAI
public import BlurtEngine
public import Foundation
public import GranaryMeetings

/// Blurt's file-transcription seam (`FileTranscribing`) on the custom endpoint:
/// what Record, meeting auto-record and a dropped file are transcribed with
/// when Granary dictates on the endpoint. The whole file goes to
/// `{base}/audio/transcriptions`; on Mistral with `diarize=true` and segment
/// timestamps, so the speakers are told apart
/// (https://docs.mistral.ai/studio/audio/speech-to-text/diarize-speakers), and
/// with the meeting's vocabulary as `context_bias`.
public struct EndpointFileTranscriber: FileTranscribing {
  private let settings: @Sendable () -> EndpointSettings
  private let apiKey: @Sendable () -> String?
  /// The words to expect in the file at a URL: the user's key terms and, for a
  /// meeting, its title and attendees (`MeetingVocabulary`).
  private let vocabulary: @Sendable (URL) async -> [String]
  /// Hears every diarized transcript with the file it came from, for the
  /// meeting notes (the `FileTranscription` keeps only the text).
  private let onTranscript: @Sendable (URL, DiarizedTranscript) -> Void
  private let transport: any HTTPTransport

  public init(
    settings: @escaping @Sendable () -> EndpointSettings = { EndpointSettings.read() },
    apiKey: @escaping @Sendable () -> String? = { EndpointKeyStore.transcription.current },
    vocabulary: @escaping @Sendable (URL) async -> [String] = { _ in [] },
    onTranscript: @escaping @Sendable (URL, DiarizedTranscript) -> Void = { _, _ in
      // Nothing keeps the segments unless the host asks.
    },
    transport: any HTTPTransport = URLSession.shared
  ) {
    self.settings = settings
    self.apiKey = apiKey
    self.vocabulary = vocabulary
    self.onTranscript = onTranscript
    self.transport = transport
  }

  public func transcribe(
    fileAt url: URL,
    onPhase: @escaping @Sendable (FileTranscriptionPhase) -> Void
  ) async throws -> FileTranscription {
    let config = settings()
    guard let key = apiKey().trimmedNonEmpty() else {
      throw BlurtError.apiKeyMissing
    }
    guard let base = EndpointSettings.baseURL(config.transcriptionURL) else {
      throw EndpointError.invalidURL(config.transcriptionURL)
    }
    onPhase(.uploading(fractionSent: 0))
    let audio = try Data(contentsOf: url)
    let terms = MeetingVocabulary.entries(await vocabulary(url))

    var form = MultipartForm()
    form.addField("model", config.transcriptionModel)
    form.addFile("file", fileName: url.lastPathComponent, contentType: Self.contentType(of: url), data: audio)
    let field = VocabularyField(for: base)
    if field == .contextBias {
      form.addField("diarize", "true")
      form.addField("timestamp_granularities", "segment")
    }
    field.add(terms, to: &form)

    var request = URLRequest(url: base.appending(path: "audio/transcriptions"))
    request.httpMethod = "POST"
    request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    request.setValue(form.contentType, forHTTPHeaderField: "Content-Type")
    request.httpBody = form.body
    // A long meeting takes minutes to transcribe; the default 60 s would cut it off.
    request.timeoutInterval = 30 * 60
    onPhase(.transcribing)

    let (data, response) = try await transport.data(for: request)
    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
    if status == 401 || status == 403 {
      throw TranscriberError.credentialRejected(CredentialFingerprint(key))
    }
    guard (200..<300).contains(status) else {
      throw EndpointError.http(status: status, body: String(decoding: data.prefix(300), as: UTF8.self))
    }
    let transcript: DiarizedTranscript
    do {
      transcript = try DiarizedTranscript(transcriptionReply: data)
    } catch {
      throw EndpointError.malformedReply
    }
    onTranscript(url, transcript)
    return FileTranscription(text: transcript.labelledText, plainText: transcript.plainText)
  }

  static func contentType(of url: URL) -> String {
    switch url.pathExtension.lowercased() {
    case "m4a", "mp4", "aac":
      "audio/mp4"

    case "mp3":
      "audio/mpeg"

    case "wav":
      "audio/wav"

    case "ogg", "opus":
      "audio/ogg"

    case "flac":
      "audio/flac"

    case "webm":
      "audio/webm"

    default:
      "application/octet-stream"
    }
  }
}
