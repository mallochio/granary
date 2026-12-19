import BlurtEngine
import GranaryEndpoint
import SwiftUI

/// Granary's dictation service: which provider dictates, the OpenAI-compatible
/// transcription and cleanup endpoints, the cleanup key, and the cleanup prompt.
/// Each field writes the `UserDefaults` slot `EndpointSettings.read()` reads at
/// every request, so endpoint changes apply to the next dictation; switching
/// provider applies after a relaunch, since the key model and transcriber are
/// built at launch.
struct EndpointSection: View {
  @AppStorage(EndpointSettings.Key.provider.defaultsKey)
  private var providerRaw = EndpointSettings.Provider.endpoint.rawValue
  @AppStorage(EndpointSettings.Key.transcriptionURL.defaultsKey)
  private var transcriptionURL = EndpointSettings.defaultTranscriptionURL
  @AppStorage(EndpointSettings.Key.transcriptionModel.defaultsKey)
  private var transcriptionModel = EndpointSettings.defaultTranscriptionModel
  @AppStorage(EndpointSettings.Key.cleanupURL.defaultsKey)
  private var cleanupURL = EndpointSettings.defaultCleanupURL
  @AppStorage(EndpointSettings.Key.cleanupModel.defaultsKey)
  private var cleanupModel = EndpointSettings.defaultCleanupModel
  @AppStorage(EndpointSettings.Key.notesModel.defaultsKey)
  private var notesModel = EndpointSettings.defaultNotesModel
  @AppStorage(EndpointSettings.Key.cleanupPrompt.defaultsKey)
  private var cleanupPrompt = ""

  @State private var cleanupKey = EndpointKeyStore.cleanup.current ?? ""
  @State private var savedCleanupKey = EndpointKeyStore.cleanup.current ?? ""

  @State private var calendarAllowed = MeetingCalendar.isAllowed

  private let launchedProvider = EndpointSettings.read().provider

  private var provider: Binding<EndpointSettings.Provider> {
    Binding(
      get: { EndpointSettings.Provider(rawValue: providerRaw) ?? .endpoint },
      set: { providerRaw = $0.rawValue }
    )
  }

  var body: some View {
    Section {
      PickerSettingRow(
        title: "Dictation service",
        systemImage: "waveform",
        accessibilityID: "granary-dictation-service",
        subtitle: "Any OpenAI-compatible transcription API, or AssemblyAI.",
        selection: provider
      ) {
        ForEach(EndpointSettings.Provider.allCases, id: \.self) { provider in
          Text(provider.label).tag(provider)
        }
      }
      if provider.wrappedValue == .endpoint {
        field("Transcription URL", id: "transcription-url", text: $transcriptionURL, prompt: EndpointSettings.defaultTranscriptionURL)
        field("Transcription model", id: "transcription-model", text: $transcriptionModel, prompt: EndpointSettings.defaultTranscriptionModel)
        field("Cleanup URL", id: "cleanup-url", text: $cleanupURL, prompt: EndpointSettings.defaultCleanupURL)
        field("Cleanup model (blank pastes the verbatim transcript)", id: "cleanup-model", text: $cleanupModel, prompt: "")
        SettingRow(title: "Cleanup API key", systemImage: "key.fill", subtitle: "Only for a cleanup host other than the transcription one.") {
          HStack(spacing: 8) {
            SecureField("", text: $cleanupKey, prompt: Text("Same as transcription"))
              .frame(maxWidth: 200)
            Button("Save") {
              if EndpointKeyStore.cleanup.save(cleanupKey.trimmedNonEmpty()) {
                savedCleanupKey = cleanupKey
              }
            }
            .disabled(cleanupKey == savedCleanupKey)
          }
        }
        promptEditor
        field("Meeting notes model (on the cleanup URL)", id: "notes-model", text: $notesModel, prompt: EndpointSettings.defaultNotesModel)
        SettingRow(
          title: "Meeting attendees",
          systemImage: "calendar",
          subtitle: "Spell the calendar meeting's title and attendees right in recordings."
        ) {
          if calendarAllowed {
            Text("Allowed").foregroundStyle(.secondary)
          } else {
            Button("Allow Calendar…") {
              Task { calendarAllowed = await MeetingCalendar.requestAccess() }
            }
          }
        }
      }
    } header: {
      Text("Dictation service")
    } footer: {
      if provider.wrappedValue != launchedProvider {
        Text("Quit and reopen Granary to switch the dictation service.")
      }
    }
  }

  private var promptEditor: some View {
    SettingsEditorField(
      label: "Cleanup prompt",
      text: $cleanupPrompt,
      prompt: Text(EndpointCleanupPrompt.defaultText(for: RewriteModeStore().mode)),
      identifier: "granary-cleanup-prompt",
      clamp: { $0 },
      input: .multiline(lines: 3...10)
    ) {
      HStack {
        Text("Blank uses Blurt's instruction. Your style and writing system are still added after it.")
          .font(.caption)
          .foregroundStyle(.secondary)
        Spacer()
        Button("Edit Default") { cleanupPrompt = EndpointCleanupPrompt.defaultText(for: RewriteModeStore().mode) }
          .disabled(!cleanupPrompt.isEmpty)
      }
    }
  }

  private func field(_ label: LocalizedStringKey, id: String, text: Binding<String>, prompt: String) -> some View {
    SettingsEditorField(
      label: label,
      text: text,
      prompt: Text(prompt),
      identifier: "granary-\(id)",
      clamp: { $0 },
      input: .multiline(lines: 1...1)
    ) { EmptyView() }
  }
}
