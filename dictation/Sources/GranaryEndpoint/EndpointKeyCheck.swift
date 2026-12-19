public import AssemblyAI
public import BlurtEngine
public import Foundation

/// Whether a pasted key works, before it is saved: `GET {base}/models`, which
/// OpenAI-compatible APIs (Mistral's included) answer 200 for a good key and
/// 401 for a refused one. Free, and sends no audio.
public enum EndpointKeyCheck {
  public static func validate(
    _ key: String,
    baseURL: String,
    transport: any HTTPTransport = URLSession.shared
  ) async -> KeyValidation {
    guard let base = EndpointSettings.baseURL(baseURL) else {
      return .unreachable
    }
    var request = URLRequest(url: base.appending(path: "models"))
    request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
    do {
      let (_, response) = try await transport.data(for: request)
      switch (response as? HTTPURLResponse)?.statusCode ?? 0 {
      case 200..<300:
        return .valid

      case 401, 403:
        return .invalid

      default:
        return .unreachable
      }
    } catch {
      return .unreachable
    }
  }
}
