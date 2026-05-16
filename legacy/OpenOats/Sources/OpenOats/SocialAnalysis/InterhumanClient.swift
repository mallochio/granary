import Foundation

// MARK: - Interhuman Error

enum InterhumanError: Error, LocalizedError, Equatable {
    case fileTooLarge(sizeMB: Double)
    case fileTooSmall
    case invalidResponse(statusCode: Int, body: String?)
    case rateLimited(retryAfterSeconds: Int?)
    case apiKeyMissing
    case fileNotFound(path: String)
    case networkError(String)
    case decodingError(String)

    var errorDescription: String? {
        switch self {
        case .fileTooLarge(let sizeMB):
            return "Video file is \(String(format: "%.1f", sizeMB))MB, exceeding the 32MB limit."
        case .fileTooSmall:
            return "Video file is too small (minimum 10KB)."
        case .invalidResponse(let code, let body):
            return "API returned HTTP \(code). \(body ?? "")"
        case .rateLimited(let seconds):
            if let seconds { return "Rate limited. Retry after \(seconds)s." }
            return "Rate limited. Please try again later."
        case .apiKeyMissing:
            return "Interhuman API key is not configured."
        case .fileNotFound(let path):
            return "Video file not found at \(path)."
        case .networkError(let message):
            return "Network error: \(message)"
        case .decodingError(let message):
            return "Failed to decode API response: \(message)"
        }
    }
}

// MARK: - Interhuman Client Protocol

/// Protocol for the Interhuman API client. Enables mocking in tests.
protocol InterhumanClientProtocol: Sendable {
    /// Upload a video file for social signal analysis.
    func analyze(videoURL: URL, includeConversationQuality: Bool) async throws -> InterhumanAnalysisResult

    /// Check if a file is within the upload size limits.
    static func validateFileSize(_ url: URL) throws
}

// MARK: - Interhuman Client

/// Client for the Interhuman social intelligence API.
/// Wraps URLSession with multipart/form-data upload.
actor InterhumanClient: InterhumanClientProtocol {
    private let apiKey: String
    private let session: URLSession
    private let baseURL: URL

    static let maxFileSizeBytes: Int64 = 32 * 1024 * 1024  // 32MB
    static let minFileSizeBytes: Int64 = 10 * 1024          // 10KB
    static let maxRetries = 3
    static let baseRetryDelay: TimeInterval = 2.0

    init(apiKey: String, session: URLSession = .shared, baseURL: URL = URL(string: "https://api.interhuman.ai/v1/upload/analyze")!) {
        self.apiKey = apiKey
        self.session = session
        self.baseURL = baseURL
    }

    func analyze(videoURL: URL, includeConversationQuality: Bool = true) async throws -> InterhumanAnalysisResult {
        guard !apiKey.isEmpty else { throw InterhumanError.apiKeyMissing }

        try Self.validateFileSize(videoURL)

        var lastError: Error?
        for attempt in 0..<Self.maxRetries {
            do {
                return try await performUpload(videoURL: videoURL, includeConversationQuality: includeConversationQuality)
            } catch let error as InterhumanError {
                switch error {
                case .rateLimited(let retryAfter):
                    let delay = TimeInterval(retryAfter ?? Int(Self.baseRetryDelay * pow(2.0, Double(attempt))))
                    try await Task.sleep(for: .seconds(delay))
                    lastError = error
                    continue
                default:
                    throw error
                }
            } catch {
                lastError = error
                if attempt < Self.maxRetries - 1 {
                    let delay = Self.baseRetryDelay * pow(2.0, Double(attempt))
                    try await Task.sleep(for: .seconds(delay))
                }
            }
        }
        throw lastError ?? InterhumanError.networkError("Unknown error after \(Self.maxRetries) retries")
    }

    // MARK: - File Validation

    static func validateFileSize(_ url: URL) throws {
        guard FileManager.default.fileExists(atPath: url.path) else {
            throw InterhumanError.fileNotFound(path: url.path)
        }
        let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
        let size = attrs[.size] as? Int64 ?? 0
        let sizeMB = Double(size) / (1024.0 * 1024.0)

        if size > maxFileSizeBytes {
            throw InterhumanError.fileTooLarge(sizeMB: sizeMB)
        }
        if size < minFileSizeBytes {
            throw InterhumanError.fileTooSmall
        }
    }

    // MARK: - Upload

    private func performUpload(videoURL: URL, includeConversationQuality: Bool) async throws -> InterhumanAnalysisResult {
        var request = URLRequest(url: baseURL)
        request.httpMethod = "POST"
        request.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")

        let boundary = "GranaryBoundary-\(UUID().uuidString)"
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")

        let body = try buildMultipartBody(
            videoURL: videoURL,
            boundary: boundary,
            includeConversationQuality: includeConversationQuality
        )

        let (data, response) = try await session.upload(for: request, from: body)

        guard let httpResponse = response as? HTTPURLResponse else {
            throw InterhumanError.networkError("Invalid response type")
        }

        switch httpResponse.statusCode {
        case 200:
            do {
                let decoder = JSONDecoder()
                return try decoder.decode(InterhumanAnalysisResult.self, from: data)
            } catch {
                throw InterhumanError.decodingError(error.localizedDescription)
            }
        case 429:
            let retryAfter = httpResponse.value(forHTTPHeaderField: "Retry-After").flatMap(Int.init)
            throw InterhumanError.rateLimited(retryAfterSeconds: retryAfter)
        default:
            let body = String(data: data, encoding: .utf8)
            throw InterhumanError.invalidResponse(statusCode: httpResponse.statusCode, body: body)
        }
    }

    // MARK: - Multipart Body

    private func buildMultipartBody(videoURL: URL, boundary: String, includeConversationQuality: Bool) throws -> Data {
        var body = Data()
        let lineBreak = "\r\n"

        // File field
        let fileData = try Data(contentsOf: videoURL)
        let filename = videoURL.lastPathComponent
        let mimeType = mimeTypeForFile(at: videoURL)

        body.append("--\(boundary)\(lineBreak)")
        body.append("Content-Disposition: form-data; name=\"file\"; filename=\"\(filename)\"\(lineBreak)")
        body.append("Content-Type: \(mimeType)\(lineBreak)\(lineBreak)")
        body.append(fileData)
        body.append(lineBreak)

        // include[] fields
        if includeConversationQuality {
            body.append("--\(boundary)\(lineBreak)")
            body.append("Content-Disposition: form-data; name=\"include[]\"\(lineBreak)\(lineBreak)")
            body.append("conversation_quality_overall")
            body.append(lineBreak)

            body.append("--\(boundary)\(lineBreak)")
            body.append("Content-Disposition: form-data; name=\"include[]\"\(lineBreak)\(lineBreak)")
            body.append("conversation_quality_timeline")
            body.append(lineBreak)
        }

        body.append("--\(boundary)--\(lineBreak)")
        return body
    }

    private func mimeTypeForFile(at url: URL) -> String {
        let ext = url.pathExtension.lowercased()
        switch ext {
        case "mp4": return "video/mp4"
        case "mov": return "video/quicktime"
        case "avi": return "video/x-msvideo"
        case "mkv": return "video/x-matroska"
        case "webm": return "video/webm"
        default: return "application/octet-stream"
        }
    }
}

// MARK: - Data Extension

private extension Data {
    mutating func append(_ string: String) {
        if let data = string.data(using: .utf8) {
            append(data)
        }
    }
}
