import AppKit
import Foundation

enum DesktopFixedLaunch {
    static let node = "/not-used-in-badge-check"
    static let script = "/not-used-in-badge-check"
}
private struct BadgeReply { var called = false; var data: Data? }
@main struct DockBadgeCheck {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.regular)
        app.finishLaunching()
        var checks = 0
        let cases: [(String, Int?)] = [
            ("{\"count\":2}", 2), ("{\"count\":1}", 1), ("{\"count\":0}", 0),
            ("{\"count\":true}", nil), ("{\"count\":1.5}", nil), ("{\"count\":-1}", nil),
            ("{\"count\":10000}", nil), ("{\"count\":1,\"extra\":1}", nil),
            ("{\"count\":\"2\"}", nil), ("{}", nil)
        ]
        for (json, expected) in cases {
            let box = UnsafeMutablePointer<BadgeReply>.allocate(capacity: 1)
            box.initialize(to: BadgeReply())
            let callback: Reply = { context, bytes, count in
                guard let context else { return }
                let value = context.assumingMemoryBound(to: BadgeReply.self)
                if let bytes, count > 0 { value.pointee.data = Data(bytes: bytes, count: count) }
                value.pointee.called = true
            }
            let previous = app.dockTile.badgeLabel
            "app.badge".withCString { method in
                Data(json.utf8).withUnsafeBytes { bytes in
                    call(method, bytes.bindMemory(to: UInt8.self).baseAddress!, bytes.count, UnsafeMutableRawPointer(box), callback)
                }
            }
            let deadline = Date(timeIntervalSinceNow: 3)
            while !box.pointee.called && Date() < deadline {
                _ = RunLoop.current.run(mode: .default, before: Date(timeIntervalSinceNow: 0.01))
            }
            guard box.pointee.called else { fatalError("native badge reply timed out") }
            if let expected {
                guard let data = box.pointee.data,
                      let value = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let result = value["result"] as? [String: Any], result["count"] as? Int == expected,
                      app.dockTile.badgeLabel == (expected == 0 ? nil : String(expected)) else { fatalError("badge readback mismatch") }
            } else {
                guard box.pointee.data == nil && app.dockTile.badgeLabel == previous else { fatalError("invalid input modified badge") }
            }
            checks += 1; box.deinitialize(count: 1); box.deallocate()
        }
        print("{\"passed\":true,\"checks\":\(checks),\"nativeDockTileCounts\":[2,1,0],\"hostStarted\":false}")
    }
}
