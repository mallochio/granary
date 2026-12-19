import BlurtEngine
import Foundation

/// A `multipart/form-data` body, the shape OpenAI-compatible
/// `/audio/transcriptions` endpoints take: text fields and one audio file.
struct MultipartForm {
  let boundary = "granary-\(UUID().uuidString)"
  private var parts = Data()

  var contentType: String { "multipart/form-data; boundary=\(boundary)" }

  /// The parts followed by the closing boundary.
  var body: Data { parts + Data("--\(boundary)--\r\n".utf8) }

  mutating func addField(_ name: String, _ value: String) {
    parts.append(Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n".utf8))
  }

  mutating func addFile(_ name: String, fileName: String, contentType: String, data: Data) {
    let header =
      "--\(boundary)\r\nContent-Disposition: form-data; name=\"\(name)\"; filename=\"\(fileName)\"\r\n"
      + "Content-Type: \(contentType)\r\n\r\n"
    parts.append(Data(header.utf8))
    parts.append(data)
    parts.append(Data("\r\n".utf8))
  }
}

/// A WAV file around the engine's captured PCM: 16-bit little-endian samples,
/// `RecordingLimits.channelCount` channels. Built byte by byte, so no unsafe
/// buffer access is needed.
enum WAV {
  static func wrap(pcm: Data, sampleRate: Int) -> Data {
    let channels = RecordingLimits.channelCount
    let bits = RecordingLimits.bitDepth
    let blockAlign = channels * bits / 8
    var file = Data("RIFF".utf8)
    file.append(littleEndian(36 + pcm.count, bytes: 4))
    file.append(Data("WAVEfmt ".utf8))
    file.append(littleEndian(16, bytes: 4))
    // Format 1: uncompressed PCM.
    file.append(littleEndian(1, bytes: 2))
    file.append(littleEndian(channels, bytes: 2))
    file.append(littleEndian(sampleRate, bytes: 4))
    file.append(littleEndian(sampleRate * blockAlign, bytes: 4))
    file.append(littleEndian(blockAlign, bytes: 2))
    file.append(littleEndian(bits, bytes: 2))
    file.append(Data("data".utf8))
    file.append(littleEndian(pcm.count, bytes: 4))
    file.append(pcm)
    return file
  }

  static func littleEndian(_ value: Int, bytes: Int) -> Data {
    Data((0..<bytes).map { index in UInt8(truncatingIfNeeded: value >> (8 * index)) })
  }
}
