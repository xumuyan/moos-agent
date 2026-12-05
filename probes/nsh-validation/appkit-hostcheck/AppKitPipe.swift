import Foundation
import CoreFoundation
import Darwin
#if N01_APPKIT_CHAT
import AppKit
@MainActor private var workspacePanel: NSOpenPanel?
#endif

public typealias Reply = @convention(c) (UnsafeMutableRawPointer?, UnsafePointer<UInt8>?, Int) -> Void

@MainActor private var pipe: DesktopPipe?

@MainActor @_cdecl("n01_pipe_start")
public func start() -> Bool {
    signal(SIGPIPE, SIG_IGN)
    pipe = try? DesktopPipe()
    return pipe != nil
}

// Rust transfers exactly one reply context. Copy borrowed bytes before queueing.
@_cdecl("n01_pipe_call")
public func call(_ method: UnsafePointer<CChar>, _ bytes: UnsafePointer<UInt8>, _ count: Int,
          _ context: UnsafeMutableRawPointer?, _ reply: Reply) {
    let method = String(cString: method), params = Data(bytes: bytes, count: count)
    DispatchQueue.main.async {
        // Only explicit catalog reads may replace a fully reaped failed Host.
        // Task submissions and outstanding operations are never replayed here.
        if ["projects.list", "sessions.list"].contains(method), pipe == nil || (pipe?.accepting == false && pipe?.exitCode != nil) {
            pipe = try? DesktopPipe()
        }
        guard let parameters = try? JSONSerialization.jsonObject(with: params) else {
            reply(context, nil, 0); return
        }
        let respond: (Result<[String: Any], Error>) -> Void = { result in
            guard case .success(let response) = result,
                  let output = try? JSONSerialization.data(withJSONObject: response) else {
                reply(context, nil, 0); return
            }
            output.withUnsafeBytes { reply(context, $0.bindMemory(to: UInt8.self).baseAddress, $0.count) }
        }
#if N01_APPKIT_CHAT
        if method == "app.badge" {
            guard let object = parameters as? [String: Any], Set(object.keys) == ["count"],
                  let number = object["count"] as? NSNumber,
                  CFGetTypeID(number) != CFBooleanGetTypeID(),
                  number.doubleValue.isFinite, number.doubleValue.rounded() == number.doubleValue,
                  (0...9999).contains(number.doubleValue) else { reply(context, nil, 0); return }
            let count = number.intValue
            NSApp.dockTile.badgeLabel = count == 0 ? nil : String(count)
            NSApp.dockTile.display()
            guard NSApp.dockTile.badgeLabel == (count == 0 ? nil : String(count)) else { reply(context, nil, 0); return }
            respond(.success(["version": 1, "id": "native-badge", "ok": true, "result": ["count": count]]))
            return
        }
#endif
        guard let pipe else { reply(context, nil, 0); return }
#if N01_APPKIT_CHAT
        if method == "projects.choose" {
            guard let empty = parameters as? [String: Any], empty.isEmpty else { reply(context, nil, 0); return }
            chooseWorkspace(using: pipe, respond: respond)
            return
        }
#endif
        pipe.call(method, params: parameters, reply: respond)
    }
}

#if N01_APPKIT_CHAT
// The renderer can request the panel, but only its confirmed URL ever reaches the Host.
@MainActor private func chooseWorkspace(using pipe: DesktopPipe,
        respond: @escaping (Result<[String: Any], Error>) -> Void) {
    guard pipe.accepting, workspacePanel == nil, NSApp.isActive, let owner = NSApp.keyWindow,
          owner.isVisible, owner.attachedSheet == nil else { respond(.failure(DesktopPipe.Failure.rejected)); return }
    let panel = NSOpenPanel()
    panel.message = "选择新会话的工作目录"
    panel.prompt = "选择文件夹"
    panel.canChooseDirectories = true
    panel.canChooseFiles = false
    panel.allowsMultipleSelection = false
    panel.canCreateDirectories = false
    workspacePanel = panel
    panel.beginSheetModal(for: owner) { status in
        workspacePanel = nil
        guard status == .OK, let url = panel.url, url.isFileURL else {
            respond(.success(["version": 1, "id": "native-picker", "ok": true, "result": ["project": NSNull()]]))
            return
        }
        pipe.call("projects.adopt", params: ["path": url.path], reply: respond)
    }
}
#endif

// NSH has returned to its owner; pump the owning run loop until DesktopPipe reaps.
@MainActor @_cdecl("n01_pipe_finish")
public func finish() -> Bool {
    guard let transport = pipe else { return false }
    transport.shutdown()
#if N01_APPKIT_CHAT
    workspacePanel?.cancel(nil)
#endif
    let deadline = ProcessInfo.processInfo.systemUptime + 24
    while transport.exitCode == nil && ProcessInfo.processInfo.systemUptime < deadline {
        _ = RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.02))
    }
    let clean = transport.exitCode == 0 && !transport.forced && transport.diagnosticsBytes == 0
    print("N01_HOST_EXIT \(transport.exitCode ?? -1) forced=\(transport.forced) stderrBytes=\(transport.diagnosticsBytes)")
    pipe = nil
    return clean
}

#if BRIDGE_CHECK
@MainActor func closePipeForCheck() async -> Bool {
    guard let transport = pipe else { return false }
    return await transport.close()
}
#endif
