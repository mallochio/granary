import BlurtAssemblyAI
import BlurtEngine
import GranaryEndpoint

extension APIKeyModel {
  /// The key dictation runs on: the custom transcription endpoint's, checked
  /// against its `/models`, or AssemblyAI's when Settings picks AssemblyAI.
  /// Read at launch, as `AppCoordinator.dictationProvider` is.
  static func granaryDictation() -> APIKeyModel {
    switch EndpointSettings.read().provider {
    case .endpoint:
      APIKeyModel(keyStore: EndpointKeyStore.transcription) { key in
        await EndpointKeyCheck.validate(key, baseURL: EndpointSettings.read().transcriptionURL)
      }

    case .assemblyAI:
      APIKeyModel()
    }
  }
}
