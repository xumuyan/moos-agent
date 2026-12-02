import { spawn } from 'node:child_process';

const messages = {
  'request-timeout': '后台应用长时间未响应，已停止本次服务；请检查实际结果后重新观察。',
  'protocol': '后台插件返回了无效数据，已停止本次服务。',
  'accessibility-required': '请为「沐码 Computer Use」授权辅助功能。', 'screen-required': '请为「沐码 Computer Use」授权屏幕录制。',
  'target-not-unique': '目标应用未运行或有多个实例，请明确目标后重试。', 'window-unavailable': '找不到唯一、可观察的目标窗口，请检查窗口是否最小化。',
  'capture-unavailable': '当前窗口无法后台截图，请打开目标窗口后重新观察。', 'stale-observation': '应用、窗口或控件已变化，已停止；请重新观察，不能重放旧动作。',
  'target-in-use': '目标应用当前正在前台使用，已拒绝写入；切换到其他应用后可再观察。',
  'control-not-writable': '该控件不可后台写入，或属于密码/受保护控件。', 'background-action-unsupported': '该控件不支持后台操作；未切换前台或发送全局按键。',
  'action-uncertain': '应用未确认动作结果，动作可能已生效；请先重新观察副作用，不能直接重试。',
  'interference-detected': '目标应用进入了前台，后台事务已停止；请检查实际结果后再观察。',
  'system-authorization-manual': '系统权限与登录授权需要你在系统界面手动完成。', 'app-unavailable': '该应用未安装或不允许后台打开。',
};
export const computerError = code => Object.assign(new Error(messages[code] ?? '后台电脑操作失败，请重新观察或检查插件。'), { code: 'computer_use', reason: code });

/** Lazy task-owned AX service. No retries; protocol/abort errors wait for child close. */
export function computerClient(helperPath) {
  let child, closed = false, sequence = 0, buffer = '', pending, failure, hard, closing;
  function ensure() {
    if (closed) throw computerError('service-closed');
    if (child) return;
    child = spawn(helperPath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    closing = new Promise(resolve => child.once('close', () => {
      closed = true; clearTimeout(hard);
      const p = pending; pending = undefined; p?.finish(failure ?? computerError('service-closed'));
      resolve();
    }));
    child.stdout.setEncoding('utf8'); child.stderr.resume();
    child.stdout.on('data', part => {
      buffer += part;
      if (Buffer.byteLength(buffer) > 2 * 1024 * 1024) { void stop(computerError('protocol')); return; }
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
        let value; try { value = JSON.parse(line); } catch { void stop(computerError('protocol')); return; }
        if (!pending || value.version !== 1 || value.id !== pending.id || typeof value.ok !== 'boolean' ||
            (value.ok ? !value.result || typeof value.result !== 'object' : typeof value.error?.code !== 'string')) { void stop(computerError('protocol')); return; }
        const p = pending; pending = undefined;
        if (!value.ok) { pending = p; void stop(computerError(value.error.code)); return; }
        p.finish(null, value.result);
      }
    });
    child.once('error', () => { failure ??= computerError('helper-unavailable'); });
  }
  async function stop(error) {
    failure ??= error; closed = true;
    if (!child) return;
    if (child.exitCode !== null || child.signalCode !== null) { await closing; return; }
    child.stdin.destroy(); child.kill('SIGTERM');
    hard ??= setTimeout(() => child.kill('SIGKILL'), 1000);
    await closing;
  }
  async function call(method, params = {}, signal) {
    signal?.throwIfAborted(); ensure();
    if (pending) throw computerError('busy');
    const id = `computer-${++sequence}`, encoded = JSON.stringify({ version: 1, id, method, params }) + '\n';
    if (Buffer.byteLength(encoded) > 65536) throw computerError('invalid-request');
    return new Promise((resolve, reject) => {
      const abort = () => { void stop(Object.assign(new Error('后台操作已取消'), { name: 'AbortError' })); };
      const timer = setTimeout(() => { void stop(computerError('request-timeout')); }, 30000);
      pending = { id, finish(error, result) { clearTimeout(timer); signal?.removeEventListener('abort', abort); error ? reject(error) : resolve(result); } };
      signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) { abort(); return; }
      child.stdin.write(encoded, error => { if (error) void stop(computerError('pipe-closed')); });
    });
  }
  return { call, close: () => stop(), get started() { return Boolean(child); }, get closed() { return closed; } };
}
