import Foundation
import Testing

@testable import BlurtEngine

/// When a recording ends for want of speech.
@Suite("Recording quiet stop")
struct RecordingQuietStopTests {
  private let start = ContinuousClock.now

  @Test("stops only once nothing has been heard for the whole gap")
  func stopsAfterTheGap() {
    let stop = RecordingQuietStop(now: start)
    #expect(!stop.isOver(now: start + RecordingQuietStop.after - .seconds(1)))
    #expect(stop.isOver(now: start + RecordingQuietStop.after))
  }

  @Test("speech restarts the clock")
  func speechResets() {
    var stop = RecordingQuietStop(now: start)
    stop.heard(at: start + .seconds(600))
    #expect(!stop.isOver(now: start + RecordingQuietStop.after))
    #expect(stop.isOver(now: start + .seconds(600) + RecordingQuietStop.after))
  }

  /// One second of 16 kHz mono S16LE at a constant amplitude, as a fraction of
  /// full scale: a square wave, whose RMS is that fraction.
  static func pcm(amplitude: Double) -> Data {
    let sample = Int16(Double(Int16.max) * amplitude)
    var data = Data()
    for index in 0..<16_000 {
      let value = index.isMultiple(of: 2) ? sample : -sample
      data.append(UInt8(truncatingIfNeeded: value))
      data.append(UInt8(truncatingIfNeeded: value >> 8))
    }
    return data
  }

  @Test("audio counts as speech only above the overlay's -50 dBFS floor")
  func levelFloor() {
    #expect(!RecordingQuietStop.isSpeech(Self.pcm(amplitude: 0)))
    // -60 dBFS: room ambience.
    #expect(!RecordingQuietStop.isSpeech(Self.pcm(amplitude: 0.001)))
    // -40 dBFS and -20 dBFS: speech.
    #expect(RecordingQuietStop.isSpeech(Self.pcm(amplitude: 0.01)))
    #expect(RecordingQuietStop.isSpeech(Self.pcm(amplitude: 0.1)))
    #expect(!RecordingQuietStop.isSpeech(Data()))
  }

  @Test("stops at the maximum length of captured time, pauses not counted")
  func maximumLength() {
    var stop = RecordingQuietStop(now: start)
    let limit = Duration.seconds(3 * 60 * 60)
    stop.heard(at: start + limit - .seconds(60))
    #expect(stop.reason(now: start + limit - .seconds(1), maximumLength: limit) == nil)
    #expect(stop.reason(now: start + limit, maximumLength: limit) == .maximumLength(limit))
    stop.resumed(after: .seconds(600))
    #expect(stop.reason(now: start + limit, maximumLength: limit) == nil)
    #expect(stop.reason(now: start + limit + .seconds(600), maximumLength: limit) == .maximumLength(limit))
  }

  @Test("quiet is reported before length")
  func quietFirst() {
    let stop = RecordingQuietStop(now: start)
    #expect(stop.reason(now: start + RecordingQuietStop.after, maximumLength: .seconds(60)) == .quiet)
  }
}
