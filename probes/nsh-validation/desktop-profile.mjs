/** Trusted, opt-in storage for synthetic restart verification. Not an importer. */
import { lstat, open, readFile, readdir, realpath, unlink } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';

const format = 'moos-n01-desktop-synthetic-v1\n';
const markerName = '.n01-profile';
const lockName = '.n01-active';
const unsafe = () => new Error('Invalid isolated desktop profile');

export async function verifyProfileEntry(path, directory) {
  const s = await lstat(path);
  if (s.uid !== process.getuid() || (s.mode & 0o7777) !== (directory ? 0o700 : 0o600) ||
      (directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1)) throw unsafe();
  return s;
}

export async function leaseDesktopProfile(root) {
  if (typeof root !== 'string' || !isAbsolute(root) || root !== await realpath(root)) throw unsafe();
  await verifyProfileEntry(root, true);
  const lockPath = join(root, lockName);
  // SQLite owns the OS lock. A killed process releases it without relying on a PID.
  const guardPath = join(root, '.n01-lease.sqlite');
  try { const file = await open(guardPath, 'wx', 0o600); await file.close(); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  await verifyProfileEntry(guardPath, false);
  const guard = new DatabaseSync(guardPath);
  let lock;
  try {
    guard.exec('PRAGMA busy_timeout=0; BEGIN EXCLUSIVE');
    try { lock = await open(lockPath, 'wx', 0o600); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      await verifyProfileEntry(lockPath, false);
      // Older releases hold this file open but do not use the SQLite guard.
      // Fail closed unless lsof confirms there is no remaining legacy owner.
      try {
        execFileSync('/usr/sbin/lsof', ['-t', '--', lockPath], { stdio: 'pipe', timeout: 5000 });
        throw new Error('Isolated desktop profile is locked');
      } catch (probe) {
        if (probe.status !== 1 || probe.stdout?.length || probe.stderr?.length) throw probe;
      }
      lock = await open(lockPath, 'r+');
    }
  } catch (error) {
    guard.close();
    if (error.code === 'ERR_SQLITE_ERROR' || error.errcode === 5) throw new Error('Isolated desktop profile is locked');
    throw error;
  }
  let release;
  const close = () => release ??= (async () => {
    try { await unlink(lockPath); }
    finally { await lock.close(); guard.close(); }
  })();
  try {
    const names = (await readdir(root)).filter(name => !name.startsWith('.n01-lease.sqlite'));
    const fresh = names.length === 1 && names[0] === lockName;
    const marker = join(root, markerName);
    if (!fresh) {
      const s = await verifyProfileEntry(marker, false);
      if (s.size !== Buffer.byteLength(format) || await readFile(marker, 'utf8') !== format) throw unsafe();
    }
    return {
      fresh, close,
      async ready() {
        if (!fresh) return;
        const f = await open(marker, 'wx', 0o600);
        try { await f.writeFile(format); await f.sync(); }
        finally { await f.close(); }
      },
    };
  } catch (error) { await close(); throw error; }
}
