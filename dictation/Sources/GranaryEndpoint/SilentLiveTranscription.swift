public import BlurtEngine
public import Foundation

/// A live session that hears the recording and says nothing: Record's stand-in
/// for AssemblyAI's realtime API when there is no AssemblyAI key. The recording
/// is saved as usual and transcribed when it stops (`EndpointFileTranscriber`);
/// only the words streaming in while it records are missing.
public final class SilentLiveTranscription: LiveTranscribing {
  private let stream: AsyncThrowingStream<LiveTurn, any Error>
  private let continuation: AsyncThrowingStream<LiveTurn, any Error>.Continuation

  public init() {
    (stream, continuation) = AsyncThrowingStream.makeStream()
  }

  public var turns: AsyncThrowingStream<LiveTurn, any Error> { stream }

  public var hearsWords: Bool { false }

  public func start() async {
    // Nothing to open.
  }

  public func send(_: Data) async {
    // The audio is kept by the recorder, not here.
  }

  public func finish() async { continuation.finish() }

  public func cancel() async { continuation.finish() }
}
