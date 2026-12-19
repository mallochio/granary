import Foundation

/// Words a meeting's transcription should expect: the meeting's title, its
/// attendees' names and the user's key terms, sent to Mistral as one
/// `context_bias` field each
/// (https://docs.mistral.ai/studio/audio/speech-to-text/bias-context-and-vocabulary).
/// Entries count against the model's context, so the list stays short.
public enum MeetingVocabulary {
  public static let maxEntries = 50

  /// `raw` trimmed, blanks and repeats dropped (first spelling kept), at most
  /// `maxEntries`.
  public static func entries(_ raw: [String]) -> [String] {
    var seen: Set<String> = []
    var entries: [String] = []
    for entry in raw {
      let trimmed = entry.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !trimmed.isEmpty, seen.insert(trimmed).inserted else {
        continue
      }
      entries.append(trimmed)
      if entries.count == maxEntries {
        break
      }
    }
    return entries
  }

  /// The display names (`CN`) on a calendar event's `ATTENDEE` and `ORGANIZER`
  /// lines, in order and without repeats. Reads the lines calendar apps
  /// actually write: parameters before `CN`, and quoted names such as
  /// `CN="Doe, Jane"`. Folded lines (RFC 5545 §3.1) are unfolded first.
  public static func attendeeNames(inCalendar icsText: String) -> [String] {
    let unfolded = icsText.replacingOccurrences(of: "\r\n ", with: "")
      .replacingOccurrences(of: "\r\n\t", with: "")
      .replacingOccurrences(of: "\n ", with: "")
      .replacingOccurrences(of: "\n\t", with: "")
    var names: [String] = []
    for line in unfolded.split(omittingEmptySubsequences: true, whereSeparator: \.isNewline) {
      guard line.hasPrefix("ATTENDEE") || line.hasPrefix("ORGANIZER"),
        let name = commonName(in: line)
      else {
        continue
      }
      let cleaned = unescape(name).trimmingCharacters(in: .whitespacesAndNewlines)
      if !cleaned.isEmpty, !names.contains(cleaned) {
        names.append(cleaned)
      }
    }
    return names
  }

  /// The `CN` parameter's value on a property line: among the parameters,
  /// which end at the first colon outside a quoted value.
  static func commonName(in line: Substring) -> String? {
    guard let marker = line.range(of: ";CN="), !line[..<marker.lowerBound].contains(":") else {
      return nil
    }
    let rest = line[marker.upperBound...]
    if rest.first == "\"" {
      let quoted = rest.dropFirst()
      guard let close = quoted.firstIndex(of: "\"") else {
        return nil
      }
      return quoted[..<close].isEmpty ? nil : String(quoted[..<close])
    }
    let value = rest.prefix { $0 != ";" && $0 != ":" }
    return value.isEmpty ? nil : String(value)
  }

  static func unescape(_ value: String) -> String {
    value.replacingOccurrences(of: "\\n", with: "\n")
      .replacingOccurrences(of: "\\,", with: ",")
      .replacingOccurrences(of: "\\;", with: ";")
  }
}
