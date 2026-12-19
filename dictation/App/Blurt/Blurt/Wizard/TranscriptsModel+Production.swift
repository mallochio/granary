import BlurtAssemblyAI
import BlurtEngine
import Foundation
import GranaryEndpoint

extension TranscriptsModel {
  /// The model as the app runs it: the user's history and Recordings folder,
  /// the microphone and system audio, and AVFoundation playback, with the
  /// recordings and files transcribed by the service dictation runs on.
  ///
  /// Granary: on the custom endpoint, a recording or file is transcribed by
  /// `EndpointFileTranscriber`, speakers told apart, with the key terms and the
  /// calendar meeting's title and attendees as vocabulary. The words stream in
  /// live only with an AssemblyAI key (its realtime API); without one the
  /// transcript arrives when the recording stops. Transforms and Read Aloud stay
  /// on AssemblyAI's key.
  static func production(provider: EndpointSettings.Provider) -> TranscriptsModel {
    let assemblyAIKey: @Sendable () -> String? = { APIKeyStore.current }
    let fileKey: @Sendable () -> String?
    let transcriber: any FileTranscribing
    let liveSession: @Sendable (String) -> any LiveTranscribing
    switch provider {
    case .endpoint:
      fileKey = { EndpointKeyStore.transcription.current }
      transcriber = EndpointFileTranscriber(
        vocabulary: { MeetingCalendar.vocabulary(for: $0) },
        // Granary: each transcript becomes a meeting with notes (`MeetingsModel`).
        onTranscript: { url, transcript in Task { @MainActor in MeetingsModel.shared.transcribed(url, transcript) } }
      )
      liveSession = { _ in
        if let key = APIKeyStore.current, !key.isEmpty {
          return AssemblyAILiveTranscription.blurt(apiKey: key)
        }
        return SilentLiveTranscription()
      }

    case .assemblyAI:
      fileKey = assemblyAIKey
      transcriber = FileTranscriber(apiKeyProvider: assemblyAIKey)
      liveSession = { key in AssemblyAILiveTranscription.blurt(apiKey: key) }
    }
    let model = TranscriptsModel(
      apiKey: fileKey,
      transcriber: transcriber,
      llm: TranscriptLLM(apiKeyProvider: assemblyAIKey),
      store: TranscriptStore(),
      recorder: SystemAudioRecorder(),
      liveSession: liveSession,
      recordingsDirectory: TranscriptStore.recordingsDirectory,
      player: ClipPlayer(),
      reader: TextReader(services: .assemblyAI())
    )
    model.maximumRecordingLength = MaximumRecordingLength.current
    return model
  }
}
