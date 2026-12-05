import Foundation
import Darwin

@main struct DesktopReconnectCheck {
    @MainActor static func main() async {
        do {
            guard start() else { throw DesktopPipe.Failure.transport }
            func request(_ method: String) async -> Bool {
                await withCheckedContinuation { continuation in
                    let callback: Reply = { context, bytes, count in
                        let state = Unmanaged<ReplyState>.fromOpaque(context!).takeRetainedValue()
                        state.resume(bytes != nil && count > 0)
                    }
                    let state = Unmanaged.passRetained(ReplyState { continuation.resume(returning: $0) })
                    method.withCString { method in
                        let bytes: [UInt8] = [123, 125]
                        bytes.withUnsafeBufferPointer { buffer in
                            call(method, buffer.baseAddress!, buffer.count, state.toOpaque(), callback)
                        }
                    }
                }
            }
            guard await request("projects.list") else { throw DesktopPipe.Failure.rejected }
            guard !(await request("sessions.list")) else { throw DesktopPipe.Failure.rejected }
            try await Task.sleep(nanoseconds: 200_000_000)
            // A write cannot revive or replay against the failed Host.
            guard !(await request("tasks.submit")) else { throw DesktopPipe.Failure.rejected }
            // Clicking a workspace lists sessions; it must recover without requiring a catalog button.
            guard await request("sessions.list") else { throw DesktopPipe.Failure.rejected }
            guard await request("projects.list") else { throw DesktopPipe.Failure.rejected }
            guard await closePipeForCheck() else { throw DesktopPipe.Failure.rejected }
            print("MOOS_RECONNECT_PASS")
        } catch {
            fputs("MOOS_RECONNECT_FAIL\n", stderr)
            exit(1)
        }
    }
}
final class ReplyState {
    let resume: (Bool) -> Void
    init(_ resume: @escaping (Bool) -> Void) { self.resume = resume }
}
