import BlurtEngine
import Foundation
import Testing

@testable import GranaryEndpoint

@Suite("EndpointCleanupPrompt and settings")
struct EndpointCleanupPromptTests {
  @Test("a custom prompt replaces Blurt's instruction but keeps the style appended")
  func customPrompt() {
    let context = TranscriptionContext(
      appName: nil,
      priorText: nil,
      styleInstructions: "Write in British English."
    )

    let custom = EndpointCleanupPrompt.instruction(prompt: "Fix typos only.", context: context, mode: .smart)
    let blurts = EndpointCleanupPrompt.instruction(prompt: "", context: context, mode: .smart)

    #expect(custom.hasPrefix("Fix typos only."))
    #expect(custom.hasSuffix("Write in British English."))
    #expect(!custom.contains("disfluencies"))
    #expect(blurts.contains("disfluencies"))
    #expect(blurts.hasSuffix("Write in British English."))
  }

  @Test("saving Blurt's default text unchanged keeps following Blurt's instruction")
  func defaultIsNotCustom() {
    #expect(!EndpointCleanupPrompt.isCustom(EndpointCleanupPrompt.defaultText(for: .smart)))
    #expect(!EndpointCleanupPrompt.isCustom(EndpointCleanupPrompt.defaultText(for: .fast) + "\n"))
    #expect(
      EndpointCleanupPrompt.instruction(prompt: EndpointCleanupPrompt.defaultText(for: .fast), context: nil, mode: .smart)
        == EndpointCleanupPrompt.defaultText(for: .smart)
    )
  }

  @Test("reads blanks as defaults, except a blank cleanup model, which turns cleanup off")
  func settingsRead() throws {
    let suite = "granary-endpoint-tests-\(UUID().uuidString)"
    let defaults = try #require(UserDefaults(suiteName: suite))
    defer { defaults.removePersistentDomain(forName: suite) }

    #expect(EndpointSettings.read(from: defaults) == EndpointSettings())

    defaults.set("nonsense", forKey: EndpointSettings.Key.provider.defaultsKey)
    defaults.set("  ", forKey: EndpointSettings.Key.transcriptionURL.defaultsKey)
    defaults.set("", forKey: EndpointSettings.Key.cleanupModel.defaultsKey)
    let read = EndpointSettings.read(from: defaults)
    #expect(read.provider == .endpoint)
    #expect(read.transcriptionURL == EndpointSettings.defaultTranscriptionURL)
    #expect(read.cleanupModel.isEmpty)
  }

  @Test("accepts only http(s) base URLs with a host")
  func baseURL() {
    #expect(EndpointSettings.baseURL(" https://api.mistral.ai/v1 ")?.host() == "api.mistral.ai")
    #expect(EndpointSettings.baseURL("mistral") == nil)
    #expect(EndpointSettings.baseURL("ftp://example.com") == nil)
  }

  @Test("checks a key against GET /models")
  func keyCheck() async {
    let cases: [(status: Int, expected: KeyValidation)] = [(200, .valid), (401, .invalid), (500, .unreachable)]
    for (status, expected) in cases {
      let transport = FakeEndpointTransport { _ in (status, Data()) }
      let result = await EndpointKeyCheck.validate("k", baseURL: "https://api.mistral.ai/v1", transport: transport)
      #expect(result == expected)
      #expect(transport.requests.first?.url?.absoluteString == "https://api.mistral.ai/v1/models")
      #expect(transport.requests.first?.value(forHTTPHeaderField: "Authorization") == "Bearer k")
    }
    let unused = FakeEndpointTransport { _ in (200, Data()) }
    #expect(await EndpointKeyCheck.validate("k", baseURL: "not a url", transport: unused) == .unreachable)
    #expect(unused.requests.isEmpty)
  }
}
