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

func installCLIIfNeeded() {
    let fm = FileManager.default
    let binDir = fm.homeDirectoryForCurrentUser.appendingPathComponent(".local/bin")
    let binPath = binDir.appendingPathComponent("granary")

    // Already installed
    if fm.fileExists(atPath: binPath.path) { return }

    // Find embedded binary in app bundle
    guard let resourcePath = Bundle.main.resourcePath else { return }
    let embeddedBinary = (resourcePath as NSString).appendingPathComponent("granary")
    guard fm.fileExists(atPath: embeddedBinary) else { return }

    // Create ~/.local/bin
    try? fm.createDirectory(at: binDir, withIntermediateDirectories: true)

    // Copy binary
    do {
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

func openChat() {
    let script = """
    tell application "Terminal"
      activate
      if (count of windows) is 0 then
        do script "granary chat --tui" in window 1
      else
        do script "granary chat --tui" in window 1
      end if
    end tell
    """
    if let appleScript = NSAppleScript(source: script) {
        var error: NSDictionary?
        appleScript.executeAndReturnError(&error)
    }
}

final class MenubarController: NSObject {
    private let statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private var timer: Timer?

    func start() {
        if let button = statusItem.button {
            if let icon = NSImage(systemSymbolName: "mic.fill", accessibilityDescription: "Granary") {
                icon.isTemplate = true
                button.image = icon
            } else {
                button.title = "G"
            }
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
                let header = NSMenuItem(title: "\(event.title) — \(formatStartsIn(event.startsInMs))", action: nil, keyEquivalent: "")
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
        controller.start()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
