import SwiftUI

struct RenameMeetingSpeakerView: View {
  @Environment(\.dismiss) private var dismiss
  @FocusState private var nameFocused: Bool
  @State private var name: String
  @State private var saveError: String?
  private let save: (String) throws -> Void

  init(name: String, save: @escaping (String) throws -> Void) {
    _name = State(initialValue: name)
    self.save = save
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Rename Speaker").font(.headline).accessibilityAddTraits(.isHeader)
      TextField("Speaker name", text: $name)
        .focused($nameFocused)
      if let saveError {
        Label(saveError, systemImage: "exclamationmark.triangle")
          .foregroundStyle(.secondary)
      }
      HStack {
        Spacer()
        Button("Cancel", role: .cancel) { dismiss() }
          .keyboardShortcut(.cancelAction)
        Button("Save", action: saveName)
          .keyboardShortcut(.defaultAction)
          .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      }
    }
    .padding(20)
    .frame(width: 340)
    .onAppear { nameFocused = true }
    .onChange(of: name) { saveError = nil }
  }

  private func saveName() {
    do {
      try save(name)
      dismiss()
    } catch {
      saveError = "Couldn’t save the name: \(error.localizedDescription)"
    }
  }
}
