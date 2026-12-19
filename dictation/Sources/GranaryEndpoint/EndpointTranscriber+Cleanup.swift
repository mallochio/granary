import BlurtAssemblyAI
import BlurtEngine
import Foundation
import os

extension EndpointTranscriber {
  /// The cleaned-up transcript, or nil when no cleanup was asked for: no cleanup
  /// model, no usable address, no key, or nothing was said. A cleanup that fails
  /// returns the verbatim transcript (best effort, as Blurt treats AssemblyAI's
  /// rewrite); only a cancellation propagates.
  func cleanedUp(
    _ verbatim: String,
    context: TranscriptionContext?,
    mode: RewriteMode,
    config: EndpointSettings,
    apiKey transcriptionKey: String
  ) async throws -> String? {
    guard verbatim.trimmedNonEmpty() != nil,
      let model = config.cleanupModel.trimmedNonEmpty(),
      let base = EndpointSettings.baseURL(config.cleanupURL),
      let key = cleanupKey().trimmedNonEmpty()
        ?? Self.sharedKey(transcriptionKey, transcriptionURL: config.transcriptionURL, cleanupURL: base)
    else {
      return nil
    }
    let instruction = EndpointCleanupPrompt.instruction(prompt: config.cleanupPrompt, context: context, mode: mode)
    do {
      let reply = try await chat(system: instruction, user: verbatim, model: model, base: base, apiKey: key)
      // Blurt's own guard: a reply that answers the transcript or repeats the
      // instruction instead of cleaning it falls back to what was said.
      return AssemblyAITranscriber.chooseTranscript(
        verbatim: verbatim,
        rewrite: reply,
        enhanced: true,
        instruction: instruction
      )
    } catch let error where error is CancellationError || (error as? URLError)?.code == .cancelled {
      throw error
    } catch {
      Self.log.error("Cleanup failed; pasting the verbatim transcript: \(error.localizedDescription, privacy: .private)")
      return verbatim
    }
  }

  /// The transcription key, but only for a cleanup endpoint on the same host:
  /// a key is never sent to a service it wasn't issued for.
  static func sharedKey(_ key: String, transcriptionURL: String, cleanupURL: URL) -> String? {
    guard let transcriptionHost = EndpointSettings.baseURL(transcriptionURL)?.host()?.lowercased(),
      transcriptionHost == cleanupURL.host()?.lowercased()
    else {
      return nil
    }
    return key
  }

  func chat(system: String, user: String, model: String, base: URL, apiKey: String) async throws -> String {
    var request = URLRequest(url: base.appending(path: "chat/completions"))
    request.httpMethod = "POST"
    request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try JSONEncoder().encode(
      ChatRequestBody(
        model: model,
        messages: [ChatRequestBody.Message(role: "system", content: system), ChatRequestBody.Message(role: "user", content: user)],
        temperature: 0
      )
    )
    let data = try await send(request, apiKey: apiKey, rejectsKey: false)
    let reply = try JSONDecoder().decode(ChatReplyBody.self, from: data)
    let content = reply.choices.first?.message.content
    guard let text = content.trimmedNonEmpty() else {
      throw EndpointError.emptyReply
    }
    return text
  }
}

/// `POST /chat/completions`, OpenAI's shape, which Mistral's API shares.
struct ChatRequestBody: Encodable {
  struct Message: Encodable {
    let role: String
    let content: String
  }

  let model: String
  let messages: [Message]
  let temperature: Double
}

/// The first choice's text, the part of a chat reply this reads.
struct ChatReplyBody: Decodable {
  struct Choice: Decodable {
    let message: Message
  }

  struct Message: Decodable {
    let content: String?
  }

  let choices: [Choice]
}
