#if os(macOS)
  import Testing

  @testable import BlurtEngine

  @Suite("Transcripts model: recording safeguard")
  @MainActor
  struct TranscriptsModelRecordingSafeguardTests {
    @Test("a session that streams no words hears loud audio; 15 quiet minutes stop it once, transcribed")
    func quietByLevel() async throws {
      let fixture = try TranscriptsModelFixture(liveSessionsHearWords: false)
      defer { fixture.removeDirectory() }
      let model = fixture.model
      model.startRecording()
      let start = ContinuousClock.now
      let loud = RecordingQuietStopTests.pcm(amplitude: 0.1)
      let ambient = RecordingQuietStopTests.pcm(amplitude: 0.001)

      model.heardAudio(loud, at: start + .seconds(600))
      model.heardAudio(ambient, at: start + .seconds(900))

      let deadline = start + .seconds(600) + RecordingQuietStop.after
      #expect(!TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: deadline - .seconds(1)))
      #expect(model.isRecording)
      #expect(TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: deadline))
      #expect(model.automaticStop == .quiet)
      #expect(!TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: start + .seconds(7200)))
      try await waitUntil { !fixture.transcriber.requested.isEmpty }
      #expect(fixture.transcriber.requested.count == 1)
    }

    @Test("a noisy room never goes quiet, so the maximum length stops it once")
    func maximumLength() async throws {
      let fixture = try TranscriptsModelFixture(liveSessionsHearWords: false)
      defer { fixture.removeDirectory() }
      let model = fixture.model
      model.maximumRecordingLength = .seconds(3 * 60 * 60)
      model.startRecording()
      let start = ContinuousClock.now
      let loud = RecordingQuietStopTests.pcm(amplitude: 0.1)

      model.heardAudio(loud, at: start + .seconds(3 * 60 * 60 - 60))
      let deadline = start + .seconds(3 * 60 * 60)
      #expect(!TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: deadline - .seconds(1)))
      #expect(TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: deadline + .seconds(1)))
      #expect(model.automaticStop == .maximumLength(.seconds(3 * 60 * 60)))
      #expect(!TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: start + .seconds(4 * 60 * 60)))
      try await waitUntil { !fixture.transcriber.requested.isEmpty }
      #expect(fixture.transcriber.requested.count == 1)
    }

    @Test("with live words, as on AssemblyAI, only words reset the quiet clock: loud audio doesn't")
    func quietByWords() async throws {
      let fixture = try TranscriptsModelFixture()
      defer { fixture.removeDirectory() }
      let model = fixture.model
      model.startRecording()
      let start = ContinuousClock.now

      model.heardAudio(RecordingQuietStopTests.pcm(amplitude: 0.1), at: start + .seconds(600))

      #expect(
        TranscriptsModel.Recording.stopIfQuietOrTooLong(in: model, now: start + RecordingQuietStop.after + .seconds(1)))
      #expect(model.automaticStop == .quiet)
    }
  }
#endif
