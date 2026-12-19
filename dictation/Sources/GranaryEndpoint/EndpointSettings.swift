import BlurtEngine
public import Foundation

/// What Granary's custom-endpoint provider reads at every request: which service
/// dictates, the OpenAI-compatible transcription endpoint (base URL and model),
/// and the optional chat endpoint that cleans the transcript up.
///
/// Read-side normalization, as the engine's stores do it: the Settings controls
/// bind `@AppStorage` to `Key.defaultsKey` and are the only writers, and a blank
/// address or transcription model reads back as the default. The cleanup model
/// is the exception — blank there means "no cleanup", so the verbatim
/// transcript is pasted.
public struct EndpointSettings: Sendable, Equatable {
  /// Which service dictation runs on. The custom endpoint is the default.
  public enum Provider: String, CaseIterable, Sendable {
    case endpoint
    case assemblyAI

    public var label: String {
      switch self {
      case .endpoint:
        "Custom endpoint"

      case .assemblyAI:
        "AssemblyAI"
      }
    }
  }

  /// The `UserDefaults` slots, under the host identity's prefix
  /// (`GranaryTranscriptionProvider`, …).
  public enum Key: String, CaseIterable, Sendable {
    case provider = "TranscriptionProvider"
    case transcriptionURL = "EndpointTranscriptionURL"
    case transcriptionModel = "EndpointTranscriptionModel"
    case cleanupURL = "EndpointCleanupURL"
    case cleanupModel = "EndpointCleanupModel"
    case cleanupPrompt = "EndpointCleanupPrompt"
    case notesModel = "EndpointNotesModel"

    public var defaultsKey: String { HostIdentity.current.defaultsPrefix + rawValue }
  }

  /// Mistral's API, whose `/audio/transcriptions` and `/chat/completions`
  /// follow OpenAI's request shape.
  public static let defaultTranscriptionURL = "https://api.mistral.ai/v1"
  /// Voxtral Mini Transcribe 3: Mistral's file transcription model, which takes
  /// `context_bias` (https://docs.mistral.ai/studio/audio/speech-to-text).
  public static let defaultTranscriptionModel = "voxtral-mini-transcribe-3"
  public static let defaultCleanupURL = "https://api.mistral.ai/v1"
  public static let defaultCleanupModel = "mistral-small-latest"
  /// Meeting notes, on the cleanup endpoint: a larger model than the cleanup's.
  public static let defaultNotesModel = "mistral-medium-latest"

  public var provider: Provider
  public var transcriptionURL: String
  public var transcriptionModel: String
  public var cleanupURL: String
  /// Blank turns the cleanup off: the verbatim transcript is pasted.
  public var cleanupModel: String
  /// Blank means Blurt's own cleanup instruction.
  public var cleanupPrompt: String
  /// The model that writes meeting notes, on the cleanup endpoint.
  public var notesModel: String

  public init(
    provider: Provider = .endpoint,
    transcriptionURL: String = EndpointSettings.defaultTranscriptionURL,
    transcriptionModel: String = EndpointSettings.defaultTranscriptionModel,
    cleanupURL: String = EndpointSettings.defaultCleanupURL,
    cleanupModel: String = EndpointSettings.defaultCleanupModel,
    cleanupPrompt: String = "",
    notesModel: String = EndpointSettings.defaultNotesModel
  ) {
    self.provider = provider
    self.transcriptionURL = transcriptionURL
    self.transcriptionModel = transcriptionModel
    self.cleanupURL = cleanupURL
    self.cleanupModel = cleanupModel
    self.cleanupPrompt = cleanupPrompt
    self.notesModel = notesModel
  }

  /// The settings as stored, with each unset or blank slot read as its default.
  public static func read(from defaults: UserDefaults = .standard) -> Self {
    func stored(_ key: Key) -> String? { defaults.string(forKey: key.defaultsKey) }
    return Self(
      provider: stored(.provider).flatMap(Provider.init(rawValue:)) ?? .endpoint,
      transcriptionURL: stored(.transcriptionURL).trimmedNonEmpty() ?? defaultTranscriptionURL,
      transcriptionModel: stored(.transcriptionModel).trimmedNonEmpty() ?? defaultTranscriptionModel,
      cleanupURL: stored(.cleanupURL).trimmedNonEmpty() ?? defaultCleanupURL,
      cleanupModel: (stored(.cleanupModel) ?? defaultCleanupModel).trimmingCharacters(in: .whitespacesAndNewlines),
      cleanupPrompt: stored(.cleanupPrompt) ?? "",
      notesModel: stored(.notesModel).trimmedNonEmpty() ?? defaultNotesModel
    )
  }

  /// An `http` or `https` URL with a host, or nil. A bare word such as
  /// "mistral" parses as a relative URL, and would fail only once it was sent.
  public static func baseURL(_ text: String) -> URL? {
    guard let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
      let scheme = url.scheme?.lowercased(), scheme == "https" || scheme == "http",
      url.host()?.isEmpty == false
    else {
      return nil
    }
    return url
  }
}
