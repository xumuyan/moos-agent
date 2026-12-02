import { existsSync } from 'node:fs';
import { chmod, lstat, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { Type } from 'typebox';
import { computerClient } from './computer-client.mjs';
import { SHARED_QUEUE } from './desktop-tools.mjs';
import { createDesktopTransaction } from './desktop-transaction.mjs';

const services = new Map();
export async function stopComputerTools(path) { await Promise.all([...(services.get(path) ?? [])].map(stop => stop())); }

/** Background-only tools. The native service retains AX references for this task. */
export function createComputerTools({ helperPath, dataDir, ownerId, getMode = () => 'workspace-write', emit = () => {}, taskSignal,
  queue = SHARED_QUEUE, compressImage, includeImages = true, clientFactory = computerClient, isEnabled = () => true }) {
  if (!helperPath || !existsSync(helperPath)) return [];
  let client = clientFactory(helperPath), disposed = false;
  const connection = () => { if (disposed) throw Error('后台插件已停止'); if (client.closed) client = clientFactory(helperPath); return client; };
  const directory = join(dataDir, 'screenshots', ownerId.replace(/[^a-zA-Z0-9_-]/g, '_'));
  const report = (phase, extra) => emit('desktop_action', { phase, owner: ownerId, label: '后台电脑操作', ...extra });
  const transaction = createDesktopTransaction({ queue, owner: ownerId, signal: taskSignal, report });
  let current;
  function access() { if (disposed || !isEnabled()) throw Error('后台 Computer Use 插件已停用'); if (getMode() === 'read-only') throw Error('当前会话为只读，后台电脑操作未执行'); taskSignal?.throwIfAborted(); }
  function checkedBundle(bundle) { if (typeof bundle !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9.-]{1,199}$/.test(bundle)) throw Error('请输入目标应用的 bundleId'); return bundle; }
  async function observe(bundleId, windowId, signal) {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const info = await lstat(directory); if (!info.isDirectory() || info.isSymbolicLink()) throw Error('截图目录无效');
    await chmod(directory, 0o700);
    const shotId = new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '-' + randomBytes(6).toString('hex');
    const output = join(directory, shotId + '.png');
    const result = await connection().call('observe', { bundleId: checkedBundle(bundleId), ...(windowId && { windowId }), output }, signal);
    if (typeof result.snapshotId !== 'string' || !result.snapshotId || !Number.isInteger(result.pid) || result.pid <= 0 ||
        !Number.isInteger(result.windowId) || result.windowId <= 0 || !Array.isArray(result.controls) || result.controls.length > 400 || result.bundleId !== bundleId) throw Error('后台观察响应无效');
    const file = await lstat(output); if (!file.isFile() || file.isSymbolicLink() || file.nlink !== 1 || file.size > 32 * 1024 * 1024) throw Error('截图文件无效');
    const bytes = await readFile(output); await chmod(output, 0o600);
    let image = { type: 'image', data: bytes.toString('base64'), mimeType: 'image/png' };
    if (includeImages && compressImage) {
      try { const packed = await compressImage(bytes, 'image/png'); image = { type: 'image', data: packed.bytes.toString('base64'), mimeType: packed.mimeType }; } catch { /* Keep actual original screenshot. */ }
    }
    emit('desktop_screenshot', { shotId, scope: 'window', imageWidth: result.imageWidth, imageHeight: result.imageHeight, size: bytes.length, savedTo: output });
    return { result, image };
  }
  const tools = [
    { name: 'desktop_backgroundapps', label: '列出可用应用', description: '列出运行中的应用；不切换窗口或移动鼠标。', parameters: Type.Object({}),
      async execute(_id, _input, signal) {
        access(); if (transaction.active()) throw Error('已有后台事务，请先结束或继续观察该事务');
        const result = await queue.withLock({ owner: ownerId, signal: AbortSignal.any([taskSignal, signal].filter(Boolean)), label: '列出应用' }, s => connection().call('apps', {}, s));
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } },
    { name: 'desktop_backgroundopen', label: '后台打开应用', description: '以不激活方式打开应用；应用若自行抢焦点则报告并停止，不能自动前台回退。', parameters: Type.Object({ bundleId: Type.String({ maxLength: 200 }) }),
      async execute(_id, input, signal) {
        access(); if (transaction.active()) throw Error('请先结束已有后台事务');
        const result = await queue.withLock({ owner: ownerId, signal: AbortSignal.any([taskSignal, signal].filter(Boolean)), label: '后台打开应用' }, s => connection().call('open', { bundleId: checkedBundle(input.bundleId) }, s));
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } },
    { name: 'desktop_backgroundobserve', label: '观察后台窗口',
      description: '观察指定应用的窗口截图和控件。首次调用开始独占桌面事务；之后须沿用返回的transactionId。只使用返回的ref，不根据坐标猜测；动作后重新观察。',
      parameters: Type.Object({ bundleId: Type.String({ maxLength: 200 }), windowId: Type.Optional(Type.Integer({ minimum: 1 })), transactionId: Type.Optional(Type.String()) }),
      async execute(_id, input, signal) {
        access();
        const id = input.transactionId ?? await transaction.begin(signal);
        if (!input.transactionId) current = undefined;
        const shot = await transaction.run(id, signal, async s => {
          if (current && (current.bundleId !== input.bundleId || (input.windowId && current.windowId !== input.windowId))) throw Error('同一后台事务不能换应用或窗口，请先结束事务');
          return observe(input.bundleId, input.windowId ?? current?.windowId, s);
        });
        current = { bundleId: input.bundleId, windowId: shot.result.windowId, snapshotId: shot.result.snapshotId };
        const observationId = transaction.recordObservation(id, current);
        return { content: [{ type: 'text', text: JSON.stringify({ ...shot.result, transactionId: id, observationId }) }, ...(includeImages ? [shot.image] : [])] };
      } },
    { name: 'desktop_backgroundact', label: '操作后台控件',
      description: '对最新观察中的控件进行press或setValue，不注入全局输入。每个observationId只用一次；应用在前台使用、控件失效、不支持后台动作或结果不确定时停止，重新观察实际副作用后再决定。',
      parameters: Type.Object({ transactionId: Type.String(), observationId: Type.String(), ref: Type.String({ maxLength: 32 }), operation: Type.Union([Type.Literal('press'), Type.Literal('setValue')]), text: Type.Optional(Type.String({ maxLength: 4000 })) }),
      async execute(_id, input, signal) {
        access();
        const result = await transaction.run(input.transactionId, signal, async (s, focus) => {
          if (!focus?.snapshotId || !/^e[1-9][0-9]{0,3}$/.test(input.ref)) throw Error('缺少当前窗口的实际控件引用');
          return connection().call('action', { snapshotId: focus.snapshotId, ref: input.ref, operation: input.operation, ...(input.operation === 'setValue' && { text: input.text ?? '' }) }, s);
        }, { requiresObservation: true, observationId: input.observationId });
        return { content: [{ type: 'text', text: '后台动作已返回；必须重新观察并核对实际结果，旧观察不能重放。\n' + JSON.stringify(result) }] };
      } },
    { name: 'desktop_backgroundend', label: '结束后台事务', description: '验证时须使用动作后重新观察得到的observationId；abort只取消本任务的后台事务。',
      parameters: Type.Object({ transactionId: Type.String(), observationId: Type.Optional(Type.String()), action: Type.Union([Type.Literal('verify'), Type.Literal('abort')]) }),
      async execute(_id, input, signal) {
        access();
        if (input.action === 'abort') await transaction.cancel(input.transactionId);
        else await transaction.run(input.transactionId, signal, s => connection().call('clear', {}, s), { finish: true, requiresObservation: true, observationId: input.observationId });
        current = undefined;
        return { content: [{ type: 'text', text: '后台事务已结束；这只确认工具收尾，不代表用户目标已完成。' }] };
      } },
  ];
  const dispose = async () => { disposed = true; await client.close(); await transaction.dispose(); services.get(helperPath)?.delete(dispose); };
  if (!services.has(helperPath)) services.set(helperPath, new Set()); services.get(helperPath).add(dispose);
  Object.defineProperty(tools, 'dispose', { value: dispose });
  return tools;
}
