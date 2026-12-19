public import BlurtEngine

/// The custom endpoints' API keys, each its own generic-password item under the
/// host identity's Keychain service — beside, never in place of, AssemblyAI's
/// (`APIKeyStore`), so switching services keeps both keys.
public struct EndpointKeyStore: APIKeyGateway {
  /// The transcription endpoint's key: what dictation needs to run.
  public static let transcription = Self(account: "TranscriptionEndpointAPIKey")
  /// The cleanup endpoint's key. Optional: on the transcription endpoint's
  /// host, the transcription key is used instead (`EndpointTranscriber`).
  public static let cleanup = Self(account: "CleanupEndpointAPIKey")

  let account: String

  public var current: String? {
    switch keychain.read() {
    case .value(let key):
      key

    case .absent, .unavailable:
      nil
    }
  }

  private var keychain: KeychainStore {
    KeychainStore(service: HostIdentity.current.keychainService, account: account)
  }

  @discardableResult
  public func save(_ key: String?) -> Bool { keychain.write(key) }
}
