import BlurtEngine
import EventKit
import Foundation

/// The calendar event a recording belongs to: the one under way when it
/// started (EventKit, with the user's permission). Its title and attendees
/// become the transcription's vocabulary, PR #18's context bias in Swift.
nonisolated enum MeetingCalendar {
  nonisolated struct Meeting: Sendable, Equatable {
    let title: String
    let attendees: [String]
  }

  static var isAllowed: Bool {
    EKEventStore.authorizationStatus(for: .event) == .fullAccess
  }

  /// Asks for calendar access (once; later asks change nothing until the user
  /// does in System Settings). True when granted.
  static func requestAccess() async -> Bool {
    (try? await EKEventStore().requestFullAccessToEvents()) ?? false
  }

  /// The timed event under way at `date`, or starting within ten minutes of
  /// it, nearest start first. Nil without permission.
  static func meeting(at date: Date) -> Meeting? {
    guard isAllowed else {
      return nil
    }
    let store = EKEventStore()
    let window = store.predicateForEvents(
      withStart: date.addingTimeInterval(-12 * 60 * 60),
      end: date.addingTimeInterval(10 * 60),
      calendars: nil
    )
    let event = store.events(matching: window)
      .filter { !$0.isAllDay && $0.endDate > date }
      .min { abs($0.startDate.timeIntervalSince(date)) < abs($1.startDate.timeIntervalSince(date)) }
    guard let event else {
      return nil
    }
    var names = (event.attendees ?? []).compactMap(\.name)
    if let organizer = event.organizer?.name {
      names.insert(organizer, at: 0)
    }
    return Meeting(title: event.title ?? "", attendees: names)
  }

  nonisolated struct Event: Sendable, Equatable {
    /// The occurrence: the event's identifier and its start, since a
    /// repeating meeting shares one identifier.
    let id: String
    let title: String
  }

  /// The timed event that has started and not ended at `date`, latest start
  /// first. Nil without permission.
  static func eventUnderWay(at date: Date) -> Event? {
    guard isAllowed else {
      return nil
    }
    let store = EKEventStore()
    let window = store.predicateForEvents(withStart: date.addingTimeInterval(-12 * 60 * 60), end: date.addingTimeInterval(60), calendars: nil)
    let event = store.events(matching: window)
      .filter { !$0.isAllDay && $0.startDate <= date && $0.endDate > date }
      .max { $0.startDate < $1.startDate }
    guard let event else {
      return nil
    }
    return Event(
      id: "\(event.eventIdentifier ?? "event")@\(Int(event.startDate.timeIntervalSince1970))",
      title: event.title ?? "Meeting"
    )
  }

  /// The user's key terms, then the title and attendees of the calendar
  /// meeting under way when the file at `url` was made.
  static func vocabulary(for url: URL) -> [String] {
    let keyTerms = KeyTermList.parse(UserDefaults.standard.string(forKey: KeyTermsStore.defaultsKey))
    guard let meeting = meeting(at: startDate(of: url)) else {
      return keyTerms
    }
    return [meeting.title] + meeting.attendees + keyTerms
  }

  /// When the file at `url` was made: a recording's start.
  static func startDate(of url: URL) -> Date {
    (try? url.resourceValues(forKeys: [.creationDateKey]).creationDate) ?? .now
  }
}
