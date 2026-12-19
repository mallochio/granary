import BlurtEngine
import Foundation

/// Granary: the setting for the longest a recording runs before it stops on
/// its own (`TranscriptsModel.maximumRecordingLength`), in whole hours.
enum MaximumRecordingLength {
  static var defaultsKey: String { HostIdentity.current.defaultsPrefix + "MaximumRecordingHours" }
  static let defaultHours = 3
  static let choices = [1, 2, 3, 4, 6, 8]

  static func duration(hours: Int) -> Duration { .seconds(hours * 60 * 60) }

  /// The stored setting, or the default.
  static var current: Duration {
    let stored = UserDefaults.standard.integer(forKey: defaultsKey)
    return duration(hours: choices.contains(stored) ? stored : defaultHours)
  }
}
