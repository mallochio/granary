import Foundation

/// The old CLI's `GeneratedNotes` and Markdown renderers at 77aaab4.
struct ExportedMeetingNotes: Codable {
  let markdown: String
  let sections: [MeetingNotes.Section]

  func render(title: String, as format: MeetingExportFormat, legacyFallback: Bool) -> String {
    let heading = "# \(title)"
    let body = markdown.trimmingCharacters(in: .whitespacesAndNewlines)
    switch format {
    case .plain, .json, .transcript:
      let text = sections.isEmpty ? body : sections.map { "## \($0.title)\n\(trimmed($0))" }.joined(separator: "\n\n")
      return text.isEmpty ? "\(heading)\n" : "\(heading)\n\n\(text)\n"
    case .obsidian:
      let tags = ["granary/meeting"] + sections.map { "granary/\($0.kind.rawValue)" }
      let frontMatter = ["---", "title: \(yamlTitle(title))", "tags:"] + tags.map { "  - \($0)" } + ["---"]
      let text =
        sections.isEmpty
        ? body
        : sections.map { section in
          let content = trimmed(section).replacingOccurrences(
            of: #"\[([0-9]{2}:[0-9]{2})\]"#, with: "[[granary/$1|$1]]", options: .regularExpression)
          return "## \(section.title)\n\(content)"
        }.joined(separator: "\n\n")
      let prefix = frontMatter.joined(separator: "\n") + (legacyFallback ? "\n\n" : "\n")
      return "\(prefix)\(heading)\n\n\(text)\n\n\(tags.map { "#\($0)" }.joined(separator: " "))"
        + (legacyFallback ? "" : "\n")
    case .notion:
      if sections.isEmpty { return "\(heading)\n\n> **Notes**\n\(quoted(body))" }
      let text = sections.map { "> \(icon($0.kind)) **\($0.title)**\n\(quoted(trimmed($0)))" }.joined(separator: "\n\n")
      return "\(heading)\n\n\(text)\n"
    }
  }

  private func trimmed(_ section: MeetingNotes.Section) -> String {
    section.content.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private func quoted(_ text: String) -> String {
    text.components(separatedBy: "\n").map { $0.isEmpty ? ">" : "> \($0)" }.joined(separator: "\n")
  }

  private func yamlTitle(_ title: String) -> String {
    guard title.rangeOfCharacter(from: CharacterSet(charactersIn: ":#\n\"'\\")) != nil else {
      return title
    }
    let encoder = JSONEncoder()
    encoder.outputFormatting = .withoutEscapingSlashes
    // JSON strings also work as double-quoted YAML scalars.
    return (try? encoder.encode(title)).map { String(decoding: $0, as: UTF8.self) } ?? title
  }

  private func icon(_ kind: MeetingNotes.SectionKind) -> String {
    switch kind {
    case .summary: "💡"
    case .decisions: "✅"
    case .actionItems: "📌"
    case .risks: "⚠️"
    case .relevantPastContext: "🗂️"
    case .openQuestions: "❓"
    }
  }
}
