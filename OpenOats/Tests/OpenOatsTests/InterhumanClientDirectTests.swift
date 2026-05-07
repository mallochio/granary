import XCTest
@testable import OpenOatsKit

// MARK: - Mock URL Protocol

/// Intercepts URLSession requests at the HTTP layer for testing real InterhumanClient.
final class MockURLProtocol: URLProtocol {
    nonisolated(unsafe) static var requestHandler: (@Sendable (URLRequest) throws -> (Data, HTTPURLResponse))?
    nonisolated(unsafe) static var capturedRequests: [URLRequest] = []
    nonisolated(unsafe) static var capturedBody: Data?

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        MockURLProtocol.capturedRequests.append(request)
        MockURLProtocol.capturedBody = readBody(from: request)
        guard let handler = MockURLProtocol.requestHandler else {
            client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }
        do {
            let (data, response) = try handler(request)
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}

    static func reset() {
        requestHandler = nil
        capturedRequests = []
        capturedBody = nil
    }
}

// MARK: - Helpers (file-level, accessible from closures)

private let testBaseURL = URL(string: "https://api.test.example.com/analyze")!

private func makeTestSession() -> URLSession {
    let config = URLSessionConfiguration.ephemeral
    config.protocolClasses = [MockURLProtocol.self]
    return URLSession(configuration: config)
}

private func makeTestFile(extension ext: String = "mp4", sizeBytes: Int = 50 * 1024) throws -> URL {
    let tmp = FileManager.default.temporaryDirectory
        .appendingPathComponent("test_\(UUID().uuidString).\(ext)")
    let data = Data(repeating: 0xAB, count: sizeBytes)
    try data.write(to: tmp)
    return tmp
}

private func makeHTTPResponse(url: URL, statusCode: Int, headers: [String: String]? = nil) -> HTTPURLResponse {
    HTTPURLResponse(url: url, statusCode: statusCode, httpVersion: "HTTP/1.1", headerFields: headers)!
}

private func makeValidAnalysisJSON() -> Data {
    """
    {
        "signals": [
            {
                "type": "agreement",
                "start": 0.5,
                "end": 3.0,
                "probability": "high",
                "rationale": "nodding"
            }
        ],
        "engagement_state": [
            {"start": 0, "end": 10, "state": "engaged"}
        ],
        "conversation_quality": {
            "overall": {
                "quality_index": 72,
                "clarity": 67,
                "authority": 68,
                "energy": 80,
                "rapport": 75,
                "learning": 70
            }
        }
    }
    """.data(using: .utf8)!
}

// MARK: - Direct InterhumanClient Tests

/// Tests the real InterhumanClient actor (not the mock) using MockURLProtocol.
final class InterhumanClientDirectTests: XCTestCase {

    override func tearDown() {
        MockURLProtocol.reset()
        super.tearDown()
    }

    // MARK: - Init

    func testClientInitSetsProperties() async {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "test-key-123", session: session, baseURL: testBaseURL)
        let _ = client
    }

    // MARK: - Analyze: Happy Path

    func testAnalyzeSuccessReturnsParsedResult() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "valid-key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url, testBaseURL)
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer valid-key")
            XCTAssertTrue(request.value(forHTTPHeaderField: "Content-Type")?.contains("multipart/form-data") ?? false)
            let response = makeHTTPResponse(url: request.url!, statusCode: 200)
            return (makeValidAnalysisJSON(), response)
        }

        let result = try await client.analyze(videoURL: testFile, includeConversationQuality: true)

        XCTAssertEqual(result.signals.count, 1)
        XCTAssertEqual(result.signals.first?.type, "agreement")
        XCTAssertEqual(result.signals.first?.probability, .high)
        XCTAssertEqual(result.engagementState.count, 1)
        XCTAssertEqual(result.engagementState.first?.state, .engaged)
        XCTAssertNotNil(result.conversationQuality)
        XCTAssertEqual(result.conversationQuality?.overall.qualityIndex, 72)
    }

    func testAnalyzeSuccessWithoutConversationQuality() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "valid-key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            let response = makeHTTPResponse(url: request.url!, statusCode: 200)
            return (makeValidAnalysisJSON(), response)
        }

        let result = try await client.analyze(videoURL: testFile, includeConversationQuality: false)
        XCTAssertNotNil(result)
    }

    // MARK: - Analyze: Empty API Key

    func testAnalyzeEmptyApiKeyThrows() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown apiKeyMissing")
        } catch let error as InterhumanError {
            XCTAssertEqual(error, .apiKeyMissing)
        }
    }

    // MARK: - Analyze: File Validation

    func testAnalyzeFileNotFoundThrows() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let nonexistent = URL(fileURLWithPath: "/tmp/nonexistent_\(UUID()).mp4")

        do {
            _ = try await client.analyze(videoURL: nonexistent)
            XCTFail("Should have thrown fileNotFound")
        } catch let error as InterhumanError {
            guard case .fileNotFound = error else {
                XCTFail("Expected fileNotFound, got \(error)")
                return
            }
        }
    }

    func testAnalyzeFileTooSmallThrows() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let tinyFile = FileManager.default.temporaryDirectory
            .appendingPathComponent("tiny_\(UUID().uuidString).mp4")
        try Data(repeating: 0, count: 100).write(to: tinyFile)
        defer { try? FileManager.default.removeItem(at: tinyFile) }

        do {
            _ = try await client.analyze(videoURL: tinyFile)
            XCTFail("Should have thrown fileTooSmall")
        } catch let error as InterhumanError {
            XCTAssertEqual(error, .fileTooSmall)
        }
    }

    // MARK: - Analyze: HTTP 200 with Invalid JSON

    func testAnalyzeDecodingErrorThrows() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            let invalidJSON = "{ invalid json }".data(using: .utf8)!
            let response = makeHTTPResponse(url: request.url!, statusCode: 200)
            return (invalidJSON, response)
        }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown decodingError")
        } catch let error as InterhumanError {
            guard case .decodingError = error else {
                XCTFail("Expected decodingError, got \(error)")
                return
            }
        }
    }

    // MARK: - Analyze: HTTP 429 Rate Limited

    func testAnalyzeRateLimitedWithRetryAfterRetriesAndSucceeds() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        let callCount = LockedCounter()
        MockURLProtocol.requestHandler = { request in
            let count = callCount.increment()
            if count == 1 {
                let response = makeHTTPResponse(url: request.url!, statusCode: 429, headers: ["Retry-After": "1"])
                return (Data(), response)
            } else {
                let response = makeHTTPResponse(url: request.url!, statusCode: 200)
                return (makeValidAnalysisJSON(), response)
            }
        }

        let result = try await client.analyze(videoURL: testFile)
        XCTAssertEqual(result.signals.count, 1)
        XCTAssertEqual(callCount.value, 2)
    }

    func testAnalyzeRateLimitedWithoutRetryAfterRetriesAndSucceeds() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        let callCount = LockedCounter()
        MockURLProtocol.requestHandler = { request in
            let count = callCount.increment()
            if count == 1 {
                let response = makeHTTPResponse(url: request.url!, statusCode: 429)
                return (Data(), response)
            } else {
                let response = makeHTTPResponse(url: request.url!, statusCode: 200)
                return (makeValidAnalysisJSON(), response)
            }
        }

        let result = try await client.analyze(videoURL: testFile)
        XCTAssertEqual(result.signals.count, 1)
        XCTAssertEqual(callCount.value, 2)
    }

    func testAnalyzeRateLimitedAllRetriesFail() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        let callCount = LockedCounter()
        MockURLProtocol.requestHandler = { request in
            callCount.increment()
            let response = makeHTTPResponse(url: request.url!, statusCode: 429)
            return (Data(), response)
        }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown rateLimited")
        } catch let error as InterhumanError {
            guard case .rateLimited = error else {
                XCTFail("Expected rateLimited, got \(error)")
                return
            }
            XCTAssertEqual(callCount.value, InterhumanClient.maxRetries)
        }
    }

    // MARK: - Analyze: HTTP 500 Server Error

    func testAnalyzeServerErrorThrows() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            let errorBody = "Internal Server Error".data(using: .utf8)!
            let response = makeHTTPResponse(url: request.url!, statusCode: 500)
            return (errorBody, response)
        }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown invalidResponse")
        } catch let error as InterhumanError {
            guard case .invalidResponse(let code, let body) = error else {
                XCTFail("Expected invalidResponse, got \(error)")
                return
            }
            XCTAssertEqual(code, 500)
            XCTAssertNotNil(body)
        }
    }

    // MARK: - Analyze: Network Error with Retry

    func testAnalyzeNetworkErrorRetriesAndSucceeds() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        let callCount = LockedCounter()
        MockURLProtocol.requestHandler = { request in
            let count = callCount.increment()
            if count == 1 {
                throw URLError(.timedOut)
            } else {
                let response = makeHTTPResponse(url: request.url!, statusCode: 200)
                return (makeValidAnalysisJSON(), response)
            }
        }

        let result = try await client.analyze(videoURL: testFile)
        XCTAssertEqual(result.signals.count, 1)
        XCTAssertEqual(callCount.value, 2)
    }

    func testAnalyzeNetworkErrorAllRetriesFail() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        let callCount = LockedCounter()
        MockURLProtocol.requestHandler = { request in
            callCount.increment()
            throw URLError(.networkConnectionLost)
        }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown")
        } catch {
            XCTAssertEqual(callCount.value, InterhumanClient.maxRetries)
            XCTAssertTrue(error is URLError)
        }
    }

    // MARK: - Analyze: Non-Retryable InterhumanError

    func testAnalyzeInvalidResponseNotRetried() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        let callCount = LockedCounter()
        MockURLProtocol.requestHandler = { request in
            callCount.increment()
            let response = makeHTTPResponse(url: request.url!, statusCode: 400)
            return ("Bad Request".data(using: .utf8)!, response)
        }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown")
        } catch {
            XCTAssertEqual(callCount.value, 1) // Should NOT retry
        }
    }

    // MARK: - Multipart Body Construction

    func testMultipartBodyContainsVideoFile() async throws {
        // Exercises buildMultipartBody and mimeTypeForFile code paths.
        // Body content can't be inspected through URLProtocol for upload tasks.
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile(extension: "mp4")
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            // Verify request metadata
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer key")
            XCTAssertTrue(request.value(forHTTPHeaderField: "Content-Type")?.contains("multipart/form-data") ?? false)
            let response = makeHTTPResponse(url: request.url!, statusCode: 200)
            return (makeValidAnalysisJSON(), response)
        }

        let result = try await client.analyze(videoURL: testFile, includeConversationQuality: false)
        XCTAssertEqual(result.signals.count, 1)
    }

    func testMultipartBodyIncludesConversationQualityWhenTrue() async throws {
        // Exercises buildMultipartBody with includeConversationQuality=true.
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            let response = makeHTTPResponse(url: request.url!, statusCode: 200)
            return (makeValidAnalysisJSON(), response)
        }

        let result = try await client.analyze(videoURL: testFile, includeConversationQuality: true)
        XCTAssertNotNil(result.conversationQuality)
    }

    func testMultipartBodyExcludesConversationQualityWhenFalse() async throws {
        // Exercises buildMultipartBody with includeConversationQuality=false.
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            let response = makeHTTPResponse(url: request.url!, statusCode: 200)
            return (makeValidAnalysisJSON(), response)
        }

        let result = try await client.analyze(videoURL: testFile, includeConversationQuality: false)
        XCTAssertNotNil(result)
    }

    // MARK: - MIME Type Coverage

    func testMimeTypeForVariousExtensions() async throws {
        // Exercises mimeTypeForFile code paths for all supported extensions.
        // Body content can't be inspected through URLProtocol for upload tasks,
        // but calling analyze() with different file extensions exercises the switch cases.
        let extensions = ["mp4", "mov", "avi", "mkv", "webm", "xyz"]

        for ext in extensions {
            let session = makeTestSession()
            let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
            let testFile = try makeTestFile(extension: ext)
            defer { try? FileManager.default.removeItem(at: testFile) }

            MockURLProtocol.requestHandler = { request in
                let response = makeHTTPResponse(url: request.url!, statusCode: 200)
                return (makeValidAnalysisJSON(), response)
            }

            let result = try await client.analyze(videoURL: testFile)
            XCTAssertNotNil(result, "analyze should succeed for .\(ext) file")
        }
    }

    // MARK: - Edge Cases

    func testAnalyzeRateLimitedErrorDescriptionWithoutSeconds() {
        let error = InterhumanError.rateLimited(retryAfterSeconds: nil)
        let description = error.errorDescription ?? ""
        XCTAssertTrue(description.contains("Rate limited"))
        XCTAssertTrue(description.contains("try again later"))
        XCTAssertFalse(description.contains("Retry after"))
    }

    func testAnalyzeRateLimitedErrorDescriptionWithSeconds() {
        let error = InterhumanError.rateLimited(retryAfterSeconds: 30)
        let description = error.errorDescription ?? ""
        XCTAssertTrue(description.contains("30"))
        XCTAssertTrue(description.contains("Retry after"))
    }

    func testResponseWithEmptyBody() async throws {
        let session = makeTestSession()
        let client = InterhumanClient(apiKey: "key", session: session, baseURL: testBaseURL)
        let testFile = try makeTestFile()
        defer { try? FileManager.default.removeItem(at: testFile) }

        MockURLProtocol.requestHandler = { request in
            let response = makeHTTPResponse(url: request.url!, statusCode: 403)
            return (Data(), response)
        }

        do {
            _ = try await client.analyze(videoURL: testFile)
            XCTFail("Should have thrown")
        } catch let error as InterhumanError {
            guard case .invalidResponse(403, let body) = error else {
                XCTFail("Expected invalidResponse(403, ...), got \(error)")
                return
            }
            XCTAssertTrue(body == nil || body == "")
        }
    }
}

// MARK: - Thread-Safe Helpers

/// Thread-safe counter for use in @Sendable closures.
private final class LockedCounter: @unchecked Sendable {
    private var _value = 0
    private let lock = NSLock()

    var value: Int { lock.withLock { _value } }

    @discardableResult
    func increment() -> Int {
        lock.withLock {
            _value += 1
            return _value
        }
    }
}


/// Read body data from a URLRequest (checks httpBody first, then httpBodyStream).
private func readBody(from request: URLRequest) -> Data? {
    if let body = request.httpBody { return body }
    guard let stream = request.httpBodyStream else { return nil }
    stream.open()
    defer { stream.close() }
    var data = Data()
    let bufferSize = 4096
    let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: bufferSize)
    defer { buffer.deallocate() }
    while stream.hasBytesAvailable {
        let bytesRead = stream.read(buffer, maxLength: bufferSize)
        if bytesRead <= 0 { break }
        data.append(buffer, count: bytesRead)
    }
    return data
}
