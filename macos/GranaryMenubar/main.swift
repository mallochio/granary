import AppKit
import Foundation

struct IpcRequest: Codable {
    let op: String
    let eventId: String?
    let title: String?
    let minutes: Int?

    init(op: String, eventId: String? = nil, title: String? = nil, minutes: Int? = nil) {
        self.op = op
        self.eventId = eventId
        self.title = title
        self.minutes = minutes
    }
}

struct AgendaEvent: Codable {
    let id: String
    let title: String
    let startsInMs: Int
    let status: String
    let processingStatus: String?
}

struct AgendaResponse: Codable {
    let recording: RecordingState?
    let events: [AgendaEvent]
}

struct RecordingState: Codable {
    let meetingId: String
    let title: String
}

struct IpcResponse: Codable {
    let ok: Bool
    let error: String?
    let agenda: AgendaResponse?
}

func granaryHome() -> String {
    ProcessInfo.processInfo.environment["GRANARY_HOME"]
        ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".granary").path
}

func daemonRequest(_ request: IpcRequest) -> IpcResponse? {
    let path = granaryHome() + "/granary.sock"
    guard let data = try? JSONEncoder().encode(request),
          let payload = String(data: data, encoding: .utf8) else { return nil }

    var readBuffer = Data()
    var result: IpcResponse?

    let socket = socket(AF_UNIX, SOCK_STREAM, 0)
    if socket == -1 { return nil }
    defer { close(socket) }

    var addr = sockaddr_un()
    addr.sun_family = sa_family_t(AF_UNIX)
    path.withCString { cstr in
        withUnsafeMutablePointer(to: &addr.sun_path) { ptr in
            let sunPath = UnsafeMutableRawPointer(ptr).assumingMemoryBound(to: CChar.self)
            strncpy(sunPath, cstr, 104)
        }
    }

    let size = MemoryLayout<sockaddr_un>.size
    let connectResult = withUnsafePointer(to: &addr) { ptr -> Int32 in
        ptr.withMemoryRebound(to: sockaddr.self, capacity: 1) { sockaddrPtr in
            Darwin.connect(socket, sockaddrPtr, socklen_t(size))
        }
    }
    if connectResult != 0 { return nil }

    let writeData = (payload + "\n").data(using: .utf8) ?? Data()
    writeData.withUnsafeBytes { raw in
        _ = Darwin.write(socket, raw.baseAddress!, writeData.count)
    }

    var foundNewline = false
    while !foundNewline {
        var chunk = [UInt8](repeating: 0, count: 4096)
        let bytesRead = Darwin.read(socket, &chunk, chunk.count)
        if bytesRead <= 0 { break }
        readBuffer.append(chunk, count: bytesRead)
        if readBuffer.contains(UInt8(ascii: "\n")) {
            foundNewline = true
        }
    }
    if let line = String(data: readBuffer, encoding: .utf8)?.split(separator: "\n").first,
       let json = line.data(using: .utf8) {
        result = try? JSONDecoder().decode(IpcResponse.self, from: json)
    }
    return result
}

func formatStartsIn(_ ms: Int) -> String {
    if ms < 0 { return "started" }
    let minutes = max(0, ms / 60_000)
    if minutes < 60 { return "in \(minutes)m" }
    return "in \(minutes / 60)h"
}

func formatProcessingStatus(_ status: String?) -> String {
    guard let status else { return "" }
    switch status {
    case "processing":
        return " (Processing…)"
    case "failed":
        return " (Failed)"
    case "imported":
        return " (Imported)"
    case "processed":
        return ""
    default:
        return " (\(status.capitalized))"
    }
}

func installCLIIfNeeded() {
    let fm = FileManager.default
    let binDir = fm.homeDirectoryForCurrentUser.appendingPathComponent(".local/bin")
    let binPath = binDir.appendingPathComponent("granary")

    // Find embedded binary in app bundle
    guard let resourcePath = Bundle.main.resourcePath else { return }
    let embeddedBinary = (resourcePath as NSString).appendingPathComponent("granary")
    guard fm.fileExists(atPath: embeddedBinary) else { return }

    // Create ~/.local/bin
    try? fm.createDirectory(at: binDir, withIntermediateDirectories: true)

    // Copy binary
    do {
        if fm.fileExists(atPath: binPath.path) {
            try fm.removeItem(atPath: binPath.path)
        }
        try fm.copyItem(atPath: embeddedBinary, toPath: binPath.path)
        // Make executable
        try fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: binPath.path)
    } catch {
        // Silent fail — user can install manually
        return
    }

    // Ensure ~/.local/bin is in PATH via shell rc
    let pathLine = "export PATH=\"$HOME/.local/bin:$PATH\""
    for rcFile in [".zshrc", ".bash_profile"] {
        let rcPath = fm.homeDirectoryForCurrentUser.appendingPathComponent(rcFile).path
        guard fm.fileExists(atPath: rcPath) else { continue }
        if let contents = try? String(contentsOfFile: rcPath, encoding: .utf8), contents.contains(".local/bin") { continue }
        if let handle = FileHandle(forWritingAtPath: rcPath) {
            handle.seekToEndOfFile()
            handle.write("\n# Added by Granary\n\(pathLine)\n".data(using: .utf8) ?? Data())
            handle.closeFile()
        }
    }
}

func shellQuote(_ value: String) -> String {
    return "'" + value.replacingOccurrences(of: "'", with: "'\\''") + "'"
}

func granaryCLIPath() -> String {
    let fm = FileManager.default
    if let resourcePath = Bundle.main.resourcePath {
        let embeddedBinary = (resourcePath as NSString).appendingPathComponent("granary")
        if fm.fileExists(atPath: embeddedBinary) { return embeddedBinary }
    }

    let installedBinary = fm.homeDirectoryForCurrentUser
        .appendingPathComponent(".local/bin/granary")
        .path
    if fm.fileExists(atPath: installedBinary) { return installedBinary }

    return "granary"
}

func appSupportDir() -> URL? {
    guard let supportDir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?
        .appendingPathComponent("Granary", isDirectory: true) else { return nil }
    try? FileManager.default.createDirectory(at: supportDir, withIntermediateDirectories: true)
    return supportDir
}

func startDaemonIfNeeded() {
    if daemonRequest(IpcRequest(op: "agenda")) != nil { return }
    guard let supportDir = appSupportDir() else { return }

    let logFile = supportDir.appendingPathComponent("daemon.log")
    FileManager.default.createFile(atPath: logFile.path, contents: nil)

    do {
        let logHandle = try FileHandle(forWritingTo: logFile)
        logHandle.seekToEndOfFile()

        let process = Process()
        process.executableURL = URL(fileURLWithPath: granaryCLIPath())
        process.arguments = ["daemon", "run"]
        var environment = ProcessInfo.processInfo.environment
        environment["GRANARY_HOME"] = granaryHome()
        process.environment = environment
        process.standardOutput = logHandle
        process.standardError = logHandle
        try process.run()
        Thread.sleep(forTimeInterval: 0.5)
    } catch {
        return
    }
}

func openChat() {
    let fm = FileManager.default
    guard let supportDir = appSupportDir() else { return }

    let commandFile = supportDir.appendingPathComponent("open-chat.command")
    let launchCommand = "exec \(shellQuote(granaryCLIPath())) chat --tui"
    let command = "#!/bin/zsh\nexec /bin/zsh -lic \(shellQuote(launchCommand))\n"
    do {
        try command.write(to: commandFile, atomically: true, encoding: .utf8)
        try fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: commandFile.path)
        NSWorkspace.shared.open(commandFile)
    } catch {
        return
    }
}

func wheatIcon() -> NSImage {
    let size = NSSize(width: 18, height: 18)
    let image = NSImage(size: size)
    image.lockFocus()

    let stroke = NSBezierPath()
    stroke.lineWidth = 1.6
    stroke.lineCapStyle = .round
    stroke.move(to: NSPoint(x: 8.5, y: 2.5))
    stroke.line(to: NSPoint(x: 9.7, y: 15.5))
    NSColor.labelColor.setStroke()
    stroke.stroke()

    func grain(_ x: CGFloat, _ y: CGFloat, _ angle: CGFloat) {
        let path = NSBezierPath(roundedRect: NSRect(x: x, y: y, width: 3.0, height: 1.9), xRadius: 1.0, yRadius: 1.0)
        var transform = AffineTransform()
        transform.translate(x: x + 1.5, y: y + 0.95)
        transform.rotate(byDegrees: angle)
        transform.translate(x: -(x + 1.5), y: -(y + 0.95))
        path.transform(using: transform)
        path.fill()
    }

    NSColor.labelColor.setFill()
    grain(9.8, 4.0, 34)
    grain(10.3, 6.4, 28)
    grain(10.6, 8.9, 22)
    grain(10.5, 11.4, 16)
    grain(5.5, 4.8, -34)
    grain(5.1, 7.2, -28)
    grain(4.8, 9.7, -22)
    grain(4.9, 12.0, -16)

    image.unlockFocus()
    image.isTemplate = true
    return image
}

final class MenubarController: NSObject {
    private let statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private var timer: Timer?

    func start() {
        if let button = statusItem.button {
            button.image = wheatIcon()
            button.imagePosition = .imageOnly
            button.title = ""
        }
        rebuildMenu()
        timer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
            self?.rebuildMenu()
        }
    }

    private func rebuildMenu() {
        let menu = NSMenu()
        let response = daemonRequest(IpcRequest(op: "agenda"))

        if let recording = response?.agenda?.recording {
            menu.addItem(withTitle: "Recording: \(recording.title)", action: nil, keyEquivalent: "")
            menu.addItem(withTitle: "Stop recording", action: #selector(stopRecording), keyEquivalent: "")
        menu.items.last?.target = self
            menu.addItem(NSMenuItem.separator())
        }

        if let events = response?.agenda?.events, !events.isEmpty {
            for event in events.prefix(4) {
                let statusSuffix = formatProcessingStatus(event.processingStatus)
                let header = NSMenuItem(title: "\(event.title)\(statusSuffix) — \(formatStartsIn(event.startsInMs))", action: nil, keyEquivalent: "")
                header.isEnabled = false
                menu.addItem(header)
                if event.status == "pending" {
                    let record = NSMenuItem(title: "  Record this meeting", action: #selector(recordEvent(_:)), keyEquivalent: "")
                    record.representedObject = event.id
                    record.target = self
                    menu.addItem(record)
                    let skip = NSMenuItem(title: "  Don't record", action: #selector(skipEvent(_:)), keyEquivalent: "")
                    skip.representedObject = event.id
                    skip.target = self
                    menu.addItem(skip)
                    let snooze = NSMenuItem(title: "  Snooze 10m", action: #selector(snoozeEvent(_:)), keyEquivalent: "")
                    snooze.representedObject = event.id
                    snooze.target = self
                    menu.addItem(snooze)
                }
            }
            menu.addItem(NSMenuItem.separator())
        } else if response == nil {
            menu.addItem(withTitle: "Daemon not running", action: nil, keyEquivalent: "")
            menu.addItem(withTitle: "Run: granary daemon run", action: nil, keyEquivalent: "")
            menu.addItem(NSMenuItem.separator())
        }

        menu.addItem(withTitle: "Ad hoc record…", action: #selector(recordAdHoc), keyEquivalent: "")
        menu.items.last?.target = self
        menu.addItem(withTitle: "Open chat…", action: #selector(openChatMenu), keyEquivalent: "")
        menu.items.last?.target = self
        menu.addItem(NSMenuItem.separator())
        menu.addItem(withTitle: "Quit Granary", action: #selector(quitDaemon), keyEquivalent: "q")
        menu.items.last?.target = self

        statusItem.menu = menu
    }

    @objc private func recordEvent(_ sender: NSMenuItem) {
        guard let eventId = sender.representedObject as? String else { return }
        _ = daemonRequest(IpcRequest(op: "record", eventId: eventId))
        rebuildMenu()
    }

    @objc private func skipEvent(_ sender: NSMenuItem) {
        guard let eventId = sender.representedObject as? String else { return }
        _ = daemonRequest(IpcRequest(op: "skip", eventId: eventId))
        rebuildMenu()
    }

    @objc private func snoozeEvent(_ sender: NSMenuItem) {
        guard let eventId = sender.representedObject as? String else { return }
        _ = daemonRequest(IpcRequest(op: "snooze", eventId: eventId, minutes: 10))
        rebuildMenu()
    }

    @objc private func stopRecording() {
        _ = daemonRequest(IpcRequest(op: "stop"))
        rebuildMenu()
    }

    @objc private func recordAdHoc() {
        _ = daemonRequest(IpcRequest(op: "record", title: "Ad hoc meeting"))
        rebuildMenu()
    }

    @objc private func openChatMenu() {
        openChat()
    }

    @objc private func quitDaemon() {
        _ = daemonRequest(IpcRequest(op: "shutdown"))
        NSApp.terminate(nil)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate {
    private let controller = MenubarController()

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
        installCLIIfNeeded()
        startDaemonIfNeeded()
        controller.start()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
