import Foundation

/// When a recording ends on its own for want of speech: once nothing has been
/// said for `after` straight, the conversation is over. Unlike
/// `MeetingAutoRecord`'s stop, this ends **any** recording — started by hand
/// or by a meeting, with the switch on or off — and needs no probe: it reads
/// only when the live transcript last heard a word. A pure value, so the rule
/// tests without a socket or a clock.
///
/// Granary: a session that streams no words (the custom endpoint without an
/// AssemblyAI key) hears the audio instead: a slice louder than the overlay's
/// speech floor (`isSpeech`) counts as something said. And any recording also
/// stops once it has captured `maximumLength` (paused time not counted), the
/// backstop for a room that never goes quiet.
struct RecordingQuietStop: Sendable {
  /// How long a recording may hear nothing before it stops.
  static let after: Duration = .seconds(15 * 60)

  /// How often the app checks.
  static let checkInterval: Duration = .seconds(5)

  private(set) var lastHeard: ContinuousClock.Instant
  private let started: ContinuousClock.Instant
  private var paused: Duration = .zero

  init(now: ContinuousClock.Instant) {
    lastHeard = now
    started = now
  }

  /// Something was said (or capture resumed after a pause): the clock restarts.
  mutating func heard(at now: ContinuousClock.Instant) {
    lastHeard = now
  }

  /// Whether it has been quiet long enough to stop.
  func isOver(now: ContinuousClock.Instant) -> Bool {
    now - lastHeard >= Self.after
  }

  /// A pause ended after `duration`: it doesn't count towards the length.
  mutating func resumed(after duration: Duration) {
    paused += duration
  }

  /// Why the recording should stop now, if it should: quiet first, then length.
  func reason(now: ContinuousClock.Instant, maximumLength: Duration) -> RecordingStopReason? {
    if isOver(now: now) {
      return .quiet
    }
    return now - started - paused >= maximumLength ? .maximumLength(maximumLength) : nil
  }

  /// Whether a slice of 16 kHz mono S16LE holds speech by its level: its RMS
  /// in dBFS above `MicCapture.meterFloorDB`, the floor below which the
  /// overlay's bars read room ambience as silence.
  static func isSpeech(_ pcm: Data) -> Bool {
    var sumOfSquares = 0.0
    var count = 0
    var index = pcm.startIndex
    while index + 1 < pcm.endIndex {
      let sample = Int16(bitPattern: UInt16(pcm[index]) | UInt16(pcm[index + 1]) << 8)
      sumOfSquares += Double(sample) * Double(sample)
      count += 1
      index += 2
    }
    guard count > 0, sumOfSquares > 0 else {
      return false
    }
    let rms = (sumOfSquares / Double(count)).squareRoot() / Double(Int16.max)
    return 20 * log10(rms) > Double(MicCapture.meterFloorDB)
  }
}

/// Granary: why a recording ended on its own.
public enum RecordingStopReason: Sendable, Equatable {
  /// Nothing was said for `RecordingQuietStop.after`.
  case quiet
  /// It captured this long.
  case maximumLength(Duration)

  static func hours(_ duration: Duration) -> String {
    let hours = duration.components.seconds / 3600
    return hours == 1 ? "1 hour" : "\(hours) hours"
  }

  /// What the app tells the user.
  public var message: String {
    switch self {
    case .quiet:
      "The recording stopped after 15 minutes without speech. Granary kept the audio and is transcribing it."

    case .maximumLength(let limit):
      "The recording stopped at its maximum length of \(Self.hours(limit)). Granary kept the audio and is transcribing it."
    }
  }
}
