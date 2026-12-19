import BlurtAssemblyAI
import BlurtEngine
import GranaryEndpoint

/// The set of engine collaborators `AppCoordinator` composes into a
/// `DictationSession` — exactly the three pipeline seams, since
/// `MicCaptureProtocol` itself carries the mic's side features (the loudness
/// `levels` stream and `warmUp()`, both defaulted for stubs). Bundling them
/// behind one value lets the app swap the whole pipeline for deterministic test
/// doubles (see `DictationComponents.uiTest()`) without `AppCoordinator` knowing
/// which implementation it got — production wiring stays the default.
struct DictationComponents {
  let mic: any MicCaptureProtocol
  let transcriber: any TranscriberProtocol
  let injector: any InjectorProtocol
  /// The press-time microphone-grant check, combined with the API-key check
  /// into the session's readiness gate: a press with the grant missing is
  /// refused as `.microphonePermissionMissing` before any capture. A seam
  /// because it reads real TCC state, which the UI tests' stub mic doesn't need.
  let microphoneBlocker: @Sendable () -> BlurtError?

  /// The real pipeline: a fresh `MicCapture`, the AssemblyAI dictation transcriber,
  /// and the clipboard-paste injector. This is what `AppCoordinator` builds, so
  /// production behavior is unchanged by the test seam existing.
  ///
  /// Granary: dictation runs on the custom endpoint by default
  /// (`EndpointTranscriber`), or on AssemblyAI when Settings picks it.
  static func production(account: AssemblyAIAccount, provider: EndpointSettings.Provider, apiKey: APIKeyModel) -> Self {
    let transcriber: any TranscriberProtocol
    switch provider {
    case .endpoint:
      transcriber = EndpointTranscriber(onKeyRejected: apiKey.rejectionRecorder())

    case .assemblyAI:
      transcriber = account.makeTranscriber()
    }
    return Self(
      mic: MicCapture(),
      transcriber: transcriber,
      injector: KeyInjector()
    ) { PermissionsChecker.microphoneBlocker() }
  }
}

// The key-storage seam (`APIKeyGateway`, with `ProductionAPIKeyStore` and the
// UI tests' `InMemoryAPIKeyStore`) lives in the engine —
// `Sources/BlurtEngine/Config/APIKeyGateway.swift` — so hosts and tests share
// one set of conformances.
//
// The UI-test sentinel API keys live in the shared `UITestIdentifiers`
// (Shared/UITestIdentifiers.swift), alongside the other test-facing constants.
