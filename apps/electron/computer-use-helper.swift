// MuMa Computer Use: a task-owned, background-only AX service. No CGEvent posting,
// application activation, window raising, global keystrokes or pointer movement.
import Foundation
import AppKit
import ApplicationServices
import ScreenCaptureKit
import CryptoKit

struct ComputerFailure: Error { let code: String }
struct ControlRef { let element: AXUIElement; let signature: String }
struct Observation {
    let id: String; let pid: pid_t; let started: TimeInterval; let windowID: CGWindowID
    let window: AXUIElement; let frame: CGRect; let windowSignature: String; let controls: [String: ControlRef]
}
@MainActor final class ComputerService {
    var observation: Observation?
    var busy = false
    let blocked = Set(["com.apple.loginwindow", "com.apple.SecurityAgent", "com.apple.systempreferences", "com.apple.authorizationhost"])
    func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
        var result: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, name as CFString, &result) == .success else { return nil }
        return result
    }
    func text(_ element: AXUIElement, _ name: String, _ limit: Int = 512) -> String {
        String((attribute(element, name) as? String ?? "").prefix(limit))
    }
    func frame(_ element: AXUIElement) -> CGRect? {
        guard let p = attribute(element, kAXPositionAttribute), CFGetTypeID(p) == AXValueGetTypeID(),
              let s = attribute(element, kAXSizeAttribute), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
        var point = CGPoint.zero, size = CGSize.zero
        guard AXValueGetValue(p as! AXValue, .cgPoint, &point), AXValueGetValue(s as! AXValue, .cgSize, &size) else { return nil }
        return CGRect(origin: point, size: size)
    }
    func rectangle(_ rect: CGRect) -> [String: Double] { ["x": rect.minX, "y": rect.minY, "width": rect.width, "height": rect.height] }
    func permissions() -> [String: Any] { ["screenCaptureGranted": CGPreflightScreenCaptureAccess(), "accessibilityGranted": AXIsProcessTrusted()] }
    func requirePermissions() throws {
        guard AXIsProcessTrusted() else { throw ComputerFailure(code: "accessibility-required") }
        guard CGPreflightScreenCaptureAccess() else { throw ComputerFailure(code: "screen-required") }
    }
    func target(_ bundle: String) throws -> NSRunningApplication {
        guard !blocked.contains(bundle) else { throw ComputerFailure(code: "system-authorization-manual") }
        let apps = NSRunningApplication.runningApplications(withBundleIdentifier: bundle).filter { !$0.isTerminated }
        guard apps.count == 1, let app = apps.first, app.launchDate != nil else { throw ComputerFailure(code: "target-not-unique") }
        return app
    }
    func describe(_ element: AXUIElement) -> [String: Any] {
        let role = text(element, kAXRoleAttribute), subrole = text(element, kAXSubroleAttribute)
        let secure = role == "AXSecureTextField" || subrole == "AXSecureTextField" || (attribute(element, "AXProtectedContent") as? Bool == true)
        var actions: CFArray?
        _ = AXUIElementCopyActionNames(element, &actions)
        var settable = DarwinBoolean(false)
        _ = AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &settable)
        var result: [String: Any] = ["role": role, "subrole": subrole, "title": text(element, kAXTitleAttribute),
            "label": text(element, kAXDescriptionAttribute), "identifier": text(element, "AXIdentifier"),
            "actions": (actions as? [String] ?? []).sorted(), "settable": settable.boolValue && !secure,
            "enabled": attribute(element, kAXEnabledAttribute) as? Bool ?? false, "secure": secure]
        if let bounds = frame(element) { result["frame"] = rectangle(bounds) }
        if role == "AXWindow" { result["document"] = text(element, kAXDocumentAttribute, 4096) }
        if !secure && ["AXTextField", "AXTextArea", "AXStaticText", "AXCheckBox", "AXRadioButton"].contains(role) {
            let count = (attribute(element, "AXNumberOfCharacters") as? NSNumber)?.intValue ?? 0
            if count <= 65536 {
                let value = attribute(element, kAXValueAttribute)
                if let string = value as? String {
                    result["value"] = String(string.prefix(512))
                    result["valueHash"] = SHA256.hash(data: Data(string.utf8)).map { String(format: "%02x", $0) }.joined()
                } else if let number = value as? NSNumber { result["value"] = number }
            }
        }
        return result
    }
    func signature(_ descriptor: [String: Any]) -> String {
        guard let bytes = try? JSONSerialization.data(withJSONObject: descriptor, options: [.sortedKeys]) else { return "invalid" }
        return SHA256.hash(data: bytes).map { String(format: "%02x", $0) }.joined()
    }
    func window(_ app: NSRunningApplication, _ wanted: CGWindowID?) throws -> (AXUIElement, CGWindowID, CGRect) {
        let application = AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(application, 1)
        guard let windows = attribute(application, kAXWindowsAttribute) as? [AXUIElement] else { throw ComputerFailure(code: "ax-unavailable") }
        let quartz = CGWindowListCopyWindowInfo([.excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        for w in windows.prefix(64) {
            if attribute(w, kAXMinimizedAttribute) as? Bool == true { continue }
            guard let bounds = frame(w) else { continue }
            let matches = quartz.filter { item in
                guard (item[kCGWindowOwnerPID as String] as? NSNumber)?.int32Value == app.processIdentifier,
                      (item[kCGWindowLayer as String] as? NSNumber)?.intValue == 0,
                      let box = item[kCGWindowBounds as String] as? NSDictionary,
                      let rect = CGRect(dictionaryRepresentation: box as CFDictionary) else { return false }
                return abs(rect.minX - bounds.minX) < 1 && abs(rect.minY - bounds.minY) < 1 && abs(rect.width - bounds.width) < 1 && abs(rect.height - bounds.height) < 1
            }
            if matches.count == 1, let id = (matches[0][kCGWindowNumber as String] as? NSNumber)?.uint32Value, wanted == nil || wanted == id { return (w, id, bounds) }
        }
        throw ComputerFailure(code: "window-unavailable")
    }
    func observe(_ params: [String: Any]) async throws -> [String: Any] {
        try requirePermissions()
        guard let bundle = params["bundleId"] as? String, let output = params["output"] as? String,
              output.hasPrefix("/"), output.hasSuffix(".png") else { throw ComputerFailure(code: "invalid-request") }
        let app = try target(bundle), wanted = (params["windowId"] as? NSNumber)?.uint32Value
        let (w, id, bounds) = try window(app, wanted)
        var refs: [String: ControlRef] = [:], rows: [[String: Any]] = [], visited = Set<String>(), limited = false
        func walk(_ element: AXUIElement, _ depth: Int, _ path: String) {
            if depth > 12 || rows.count >= 400 { limited = true; return }
            let descriptor = describe(element), key = "e\(rows.count + 1)"
            let stamp = signature(descriptor)
            // Paths are just for display; actions use retained, actual AX objects.
            if visited.contains(path) { return }; visited.insert(path)
            refs[key] = ControlRef(element: element, signature: stamp)
            var row = descriptor; row["ref"] = key; row["depth"] = depth; rows.append(row)
            if let children = attribute(element, kAXChildrenAttribute) as? [AXUIElement] {
                if children.count > 100 { limited = true }
                for (index, child) in children.prefix(100).enumerated() { walk(child, depth + 1, path + ".\(index)") }
            }
        }
        walk(w, 0, "window")
        let windowStamp = signature(describe(w))
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        guard let captured = content.windows.first(where: { $0.windowID == id && $0.owningApplication?.processID == app.processIdentifier }) else { throw ComputerFailure(code: "capture-unavailable") }
        let filter = SCContentFilter(desktopIndependentWindow: captured), config = SCStreamConfiguration()
        config.showsCursor = false
        config.width = max(1, Int((captured.frame.width * CGFloat(filter.pointPixelScale)).rounded()))
        config.height = max(1, Int((captured.frame.height * CGFloat(filter.pointPixelScale)).rounded()))
        guard config.width <= 8000, config.height <= 8000, config.width * config.height <= 24000000 else { throw ComputerFailure(code: "capture-too-large") }
        let image = try await SCScreenshotManager.captureImage(contentFilter: filter, configuration: config)
        guard let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]), png.count <= 32 * 1024 * 1024 else { throw ComputerFailure(code: "capture-too-large") }
        guard let current = NSRunningApplication(processIdentifier: app.processIdentifier), !current.isTerminated,
              current.launchDate == app.launchDate, frame(w) == bounds,
              signature(describe(w)) == windowStamp else { throw ComputerFailure(code: "stale-observation") }
        try png.write(to: URL(fileURLWithPath: output), options: .atomic)
        let token = UUID().uuidString
        observation = Observation(id: token, pid: app.processIdentifier, started: app.launchDate!.timeIntervalSince1970, windowID: id, window: w, frame: bounds, windowSignature: windowStamp, controls: refs)
        return ["snapshotId": token, "bundleId": bundle, "pid": app.processIdentifier, "windowId": id, "controls": rows, "limited": limited,
                "isForeground": NSWorkspace.shared.frontmostApplication?.processIdentifier == app.processIdentifier,
                "imageWidth": image.width, "imageHeight": image.height]
    }
    func action(_ params: [String: Any]) throws -> [String: Any] {
        try requirePermissions()
        guard let current = observation, params["snapshotId"] as? String == current.id,
              let ref = params["ref"] as? String, let item = current.controls[ref],
              let operation = params["operation"] as? String else { throw ComputerFailure(code: "stale-observation") }
        observation = nil // Every action, even a failed/uncertain one, consumes this observation.
        guard let app = NSRunningApplication(processIdentifier: current.pid), !app.isTerminated,
              app.launchDate?.timeIntervalSince1970 == current.started, !blocked.contains(app.bundleIdentifier ?? ""), frame(current.window) == current.frame,
              signature(describe(current.window)) == current.windowSignature,
              signature(describe(item.element)) == item.signature else { throw ComputerFailure(code: "stale-observation") }
        let beforeApp = NSWorkspace.shared.frontmostApplication?.processIdentifier
        guard beforeApp != current.pid else { throw ComputerFailure(code: "target-in-use") }
        let descriptor = describe(item.element)
        guard descriptor["secure"] as? Bool == false, descriptor["enabled"] as? Bool == true else { throw ComputerFailure(code: "control-not-writable") }
        AXUIElementSetMessagingTimeout(item.element, 2)
        let result: AXError
        if operation == "press" {
            guard (descriptor["actions"] as? [String] ?? []).contains(kAXPressAction) else { throw ComputerFailure(code: "background-action-unsupported") }
            result = AXUIElementPerformAction(item.element, kAXPressAction as CFString)
        } else if operation == "setValue", let text = params["text"] as? String, text.utf8.count <= 16000,
                  descriptor["settable"] as? Bool == true, ["AXTextField", "AXTextArea"].contains(descriptor["role"] as? String ?? "") {
            result = AXUIElementSetAttributeValue(item.element, kAXValueAttribute as CFString, text as CFString)
        } else { throw ComputerFailure(code: "background-action-unsupported") }
        guard result == .success else { throw ComputerFailure(code: "action-uncertain") }
        guard NSWorkspace.shared.frontmostApplication?.processIdentifier != current.pid else { throw ComputerFailure(code: "interference-detected") }
        return ["performed": true, "needsObservation": true, "windowId": current.windowID]
    }
    func open(_ params: [String: Any]) async throws -> [String: Any] {
        guard let bundle = params["bundleId"] as? String, !blocked.contains(bundle), let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundle) else { throw ComputerFailure(code: "app-unavailable") }
        let before = NSWorkspace.shared.frontmostApplication?.processIdentifier
        let config = NSWorkspace.OpenConfiguration(); config.activates = false; config.hidesOthers = false
        let app: NSRunningApplication = try await withCheckedThrowingContinuation { continuation in
            NSWorkspace.shared.openApplication(at: url, configuration: config) { app, error in
                if let app = app, error == nil { continuation.resume(returning: app) }
                else { continuation.resume(throwing: ComputerFailure(code: "open-failed")) }
            }
        }
        guard before == app.processIdentifier || NSWorkspace.shared.frontmostApplication?.processIdentifier != app.processIdentifier else { throw ComputerFailure(code: "interference-detected") }
        return ["pid": app.processIdentifier, "bundleId": bundle, "activated": false]
    }
    func handle(_ request: [String: Any]) async -> [String: Any] {
        let id = request["id"] as? String ?? "invalid"
        guard !busy, request["version"] as? Int == 1, let method = request["method"] as? String,
              let params = request["params"] as? [String: Any] else { return reply(id, error: "invalid-request") }
        busy = true; defer { busy = false }
        do {
            let result: [String: Any]
            switch method {
            case "capabilities": result = ["protocolVersion": 1, "backgroundOnly": true, "permissions": permissions()]
            case "request-permission":
                if params["kind"] as? String == "screen" { _ = CGRequestScreenCaptureAccess() }
                else if params["kind"] as? String == "accessibility" { _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) }
                else { throw ComputerFailure(code: "invalid-request") }
                result = permissions()
            case "apps": result = ["apps": NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular && !blocked.contains($0.bundleIdentifier ?? "") }.prefix(100).map { ["pid": $0.processIdentifier, "bundleId": $0.bundleIdentifier ?? "", "name": $0.localizedName ?? ""] }]
            case "open": result = try await open(params)
            case "observe": result = try await observe(params)
            case "action": result = try action(params)
            case "clear": observation = nil; result = ["cleared": true]
            default: throw ComputerFailure(code: "invalid-request")
            }
            return ["version": 1, "id": id, "ok": true, "result": result]
        } catch let error as ComputerFailure { return reply(id, error: error.code) }
        catch { return reply(id, error: "native-failed") }
    }
    func reply(_ id: String, error: String) -> [String: Any] { ["version": 1, "id": id, "ok": false, "error": ["code": error]] }
}

// The readability callback is Sendable. Own mutable framing state behind one lock
// instead of capturing a mutable local in a potentially concurrent callback.
final class ComputerInputBuffer: @unchecked Sendable {
    private let lock = NSLock()
    private var bytes = Data()
    func append(_ part: Data) -> [Data] {
        lock.lock(); defer { lock.unlock() }
        bytes.append(part)
        if bytes.count > 128 * 1024 { exit(2) }
        var lines: [Data] = []
        while let end = bytes.firstIndex(of: 10) {
            let line = Data(bytes[..<end]); bytes.removeSubrange(...end)
            if line.count > 65536 { exit(2) }
            lines.append(line)
        }
        return lines
    }
}

@main struct ComputerMain {
    @MainActor static func main() {
        NSApplication.shared.setActivationPolicy(.prohibited)
        let service = ComputerService(), input = FileHandle.standardInput
        let buffered = ComputerInputBuffer()
        input.readabilityHandler = { handle in
            let part = handle.availableData
            if part.isEmpty { handle.readabilityHandler = nil; exit(0) }
            for line in buffered.append(part) {
                guard line.count <= 65536, let value = try? JSONSerialization.jsonObject(with: line), let request = value as? [String: Any] else { exit(2) }
                Task { @MainActor in
                    let result = await service.handle(request)
                    guard let bytes = try? JSONSerialization.data(withJSONObject: result, options: [.sortedKeys]), bytes.count < 2 * 1024 * 1024 else { exit(2) }
                    FileHandle.standardOutput.write(bytes); FileHandle.standardOutput.write(Data([10]))
                }
            }
        }
        NSApplication.shared.run()
    }
}
