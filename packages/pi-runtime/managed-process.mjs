import { spawn } from 'node:child_process';

/** Only the detached process group created here is signalled; settle after close. */
export function managedProcess(executable, args, { cwd, env, signal, timeoutMs = 60000, maxBytes = 8 * 1024 * 1024 } = {}) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, { cwd, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = []; let bytes = 0, failure, hard;
    const terminate = () => { try { process.kill(process.platform === 'win32' ? child.pid : -child.pid, 'SIGTERM'); } catch {} };
    const stop = error => {
      if (failure) return; failure = error; terminate();
      hard = setTimeout(() => { try { process.kill(process.platform === 'win32' ? child.pid : -child.pid, 'SIGKILL'); } catch {} }, 1000);
    };
    const abort = () => stop(Object.assign(new Error('操作已取消'), { name: 'AbortError' }));
    const timeout = setTimeout(() => stop(Object.assign(new Error('操作超时'), { code: 'timeout' })), timeoutMs);
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    child.stdout.on('data', part => { bytes += part.length; if (bytes > maxBytes) stop(new Error('资源输出超限')); else chunks.push(part); });
    child.stderr.resume(); // Git stderr may contain local paths or credentials; never forward it.
    child.once('error', error => { failure ??= Object.assign(new Error('无法启动本地工具'), { code: error.code }); });
    child.once('close', code => {
      clearTimeout(timeout); clearTimeout(hard); signal?.removeEventListener('abort', abort);
      if (failure) reject(failure);
      else if (code !== 0) reject(Object.assign(new Error('资源下载失败，请检查公开仓库地址、版本或网络'), { code: 'resource_fetch_failed' }));
      else resolve(Buffer.concat(chunks));
    });
  });
}
