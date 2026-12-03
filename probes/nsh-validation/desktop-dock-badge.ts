// One in-flight native write; later counts replace queued older counts.
export function dockBadgeSync(write: (count: number) => Promise<number>, report: (failed: boolean) => void) {
  let desired: number | undefined, version = 0, applied = -1, active = false, disposed = false;
  async function pump() {
    if (active || disposed) return;
    active = true;
    try {
      while (!disposed && desired !== undefined && applied !== version) {
        const count = desired, request = version;
        try {
          if (await write(count) !== count) throw Error('badge_not_applied');
          if (disposed) return;
          applied = request;
          if (request === version) report(false);
        } catch {
          if (disposed) return;
          if (request !== version) continue;
          report(true); return;
        }
      }
    } finally { active = false; }
  }
  return {
    sync(count: number, force = false) {
      if (disposed || !Number.isInteger(count) || count < 0 || count > 9999) return;
      if (!force && desired === count) return;
      desired = count; version++; void pump();
    },
    dispose() { disposed = true; },
  };
}
