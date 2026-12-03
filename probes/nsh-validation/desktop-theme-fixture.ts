// Explicit synthetic bridge responses for view verification. No real PI task claim.
import type { DesktopModelCatalog } from './desktop-contract';
export function fixture(options: { long?: boolean; error?: boolean; empty?: boolean; longNames?: boolean; dense?: boolean; chatCards?: boolean; composer?: boolean } = {}) {
  let stopped = false, lastCancelAt = 0;
  const models: DesktopModelCatalog = { options: [
    { id: 'fixture', label: '本地夹具 · 标准', group: { id: 'local', label: '本地夹具' } },
    { id: 'fixture-alternate', label: '本地夹具 · 备选', group: options.composer ? { id: 'preview', label: '合成模型组 A' } : { id: 'local', label: '本地夹具' },
      reasoning: { defaultId: 'high', levels: [{ id: 'low', label: 'Low' }, { id: 'high', label: 'High' }] } },
    ...Array.from({ length: options.composer ? 8 : 0 }, (_, i) => ({ id: `demo-${i + 1}`, label: `nsh-${i + 1}-local`,
      group: i < 5 ? { id: 'preview', label: '合成模型组 A' } : { id: 'preview-b', label: '合成模型组 B' } })),
  ], defaultId: options.composer ? 'fixture-alternate' : 'fixture' };
  let sentModel = '', sentEffort = '', submitCount = 0, cancelCount = 0;
  const ok = (result: unknown) => ({ version: 1, id: 'theme-fixture', ok: true, result });
  const task = (p: any, status: string) => ({ id: p.taskId ?? 'theme-task', projectId: p.projectId, sessionId: p.sessionId, status, errorCode: null });
  return {
    'app.badge': (p: { count: number }) => ok({ count: p.count }),
    'projects.list': () => ok({ models, projects: options.empty ? [] : options.dense ? Array.from('abcdefgh', (id, i) => ({ id, name: `主题验证 ${String.fromCharCode(65 + i)}` })) : [{ id: 'a', name: options.longNames ? '主题验证 A 很长的项目名称用于检查丝带文字安全域与截断' : '主题验证 A' }, { id: 'b', name: '主题验证 B' }] }),
    'sessions.list': (p: any) => ok({ sessions: options.dense ? Array.from({ length: 16 }, (_, i) => ({ id: `${p.projectId}-${i}`, projectId: p.projectId, title: `合成会话 ${i + 1}` })) : [{ id: `s-${p.projectId}`, projectId: p.projectId, title: '独立会话' }, { id: `other-${p.projectId}`, projectId: p.projectId, title: '第二会话' }] }),
    'sessions.create': (p: any) => ok({ session: { id: 'created', projectId: p.projectId, title: p.title } }),
    'tasks.submit': (p: any) => { if (options.error) throw Error('private-secret'); sentModel = p.modelId; sentEffort = p.reasoningEffort; submitCount++; stopped = false; return ok({ task: task(p, 'queued'), replayed: false }); },
    'tasks.events': (p: any) => {
      const start = p.cursor ? Number(p.cursor.split(':')[1]) : 0;
      // In the composer scenario acknowledge first, then expose a terminal page with
      // backlog, then deliver the last event. Other fixtures keep their original timing.
      const terminal = stopped && (!options.composer || Date.now() - lastCancelAt >= 1100);
      const total = options.long ? 1000 : options.chatCards ? 5 : options.composer && terminal ? 5 : 3;
      const end = Math.min(start + (options.composer && start === 3 ? 1 : 100), total);
      const events = Array.from({ length: end - start }, (_, i) => {
        const sequence = start + i + 1;
        if (sequence >= 4 && options.composer) return { sequence, type: 'task_state', payload: { status: 'cancelled', errorCode: null } };
        if (sequence === 4 && options.chatCards) return { sequence, type: 'tool_start', payload: { toolCallId: 'tool-4', toolName: 'write' } };
        if (sequence === 5 && options.chatCards) return { sequence, type: 'tool_end', payload: { toolCallId: 'tool-4', toolName: 'write', isError: false } };
        return options.long || sequence === 2 ? { sequence, type: 'tool_start', payload: { toolCallId: `tool-${sequence}`, toolName: 'read' } } :
          sequence === 3 ? { sequence, type: 'tool_end', payload: { toolCallId: 'tool-2', toolName: 'read', isError: true } } :
          { sequence, type: 'text_delta', payload: { delta: '主题测试夹具：公开流式文本（不是实际任务）', truncated: false } };
      });
      return ok({ task: task(p, terminal ? 'cancelled' : 'running'), terminal, events, cursor: `${p.taskId}:${end}`, hasMore: end < total });
    },
    diagnostics: () => ({ sentModel, sentEffort, submitCount, cancelCount }),
    'tasks.cancel': (p: any) => { cancelCount++; stopped = true; lastCancelAt = Date.now(); return ok({ task: task(p, 'running') }); },
  };
}
