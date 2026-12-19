import AppKit
import GranaryMeetings
import SwiftUI
import UniformTypeIdentifiers

struct MeetingExportMenu: View {
  let library: MeetingLibrary
  let meeting: Meeting
  let hasNotes: Bool
  let hasTranscript: Bool
  @State private var exportError: String?
  @State private var exporting = false

  init(library: MeetingLibrary, meeting: Meeting, hasNotes: Bool, hasTranscript: Bool) {
    self.library = library
    self.meeting = meeting
    self.hasNotes = hasNotes
    self.hasTranscript = hasTranscript
  }

  var body: some View {
    let structured = library.hasStructuredNotes(for: meeting)
    Menu("Export", systemImage: "square.and.arrow.up") {
      Button("Plain Markdown…") { chooseDestination(for: .plain) }
        .disabled(!hasNotes && !structured)
      Button("Obsidian Markdown…") { chooseDestination(for: .obsidian) }
        .disabled(!hasNotes && !structured)
      Button("Notion Markdown…") { chooseDestination(for: .notion) }
        .disabled(!hasNotes && !structured)
      Button("Structured JSON…") { chooseDestination(for: .json) }
        .disabled(!structured)
      Divider()
      Button("Timestamped Transcript…") { chooseDestination(for: .transcript) }
        .disabled(!hasTranscript)
    }
    .fixedSize()
    .disabled(exporting || (!hasNotes && !structured && !hasTranscript))
    .alert(
      "Couldn’t Export Meeting",
      isPresented: Binding(get: { exportError != nil }, set: { if !$0 { exportError = nil } })
    ) {
      Button("OK", role: .cancel) { exportError = nil }
    } message: {
      Text(exportError ?? "")
    }
  }

  private func chooseDestination(for format: MeetingExportFormat) {
    exporting = true
    let panel = NSSavePanel()
    // New Folder would let the panel write before we validate its destination.
    panel.canCreateDirectories = false
    panel.allowedContentTypes = [format == .json ? .json : UTType(filenameExtension: "md") ?? .plainText]
    let title = meeting.record.title.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-")
    let suffix = format == .transcript ? " - Transcript" : ""
    panel.nameFieldStringValue = "\(title)\(suffix).\(format == .json ? "json" : "md")"

    Task { @MainActor in
      defer { exporting = false }
      let response =
        if let window = NSApp.keyWindow {
          await panel.beginSheetModal(for: window)
        } else {
          await panel.begin()
        }
      guard response == .OK, let url = panel.url else {
        return
      }
      do {
        try library.export(meeting, as: format, to: url)
      } catch {
        exportError = error.localizedDescription
      }
    }
  }
}
