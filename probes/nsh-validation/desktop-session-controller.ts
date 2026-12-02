import type { Calls, Method, Project, Session, Scope, Task, TaskRef } from './desktop-contract';
export type DesktopCall = <M extends Method>(method: M, params: Calls[M]['params']) => Promise<Calls[M]['result']>;
export type Row = { role: string; body: string; key?: string; toolCallId?: string; sequence?: number; commandPreview?: string; outputPreview?: string; phase?: string; round?: number; toolName?: string };
export type Conversation = { scope: Scope; rows: Row[]; task: Task | null; busy: boolean; stopping: boolean;
  error: string; sequence: number; cursor: string | null; drained: boolean; polls: number; droppedRows?: number };
const statuses = ['queued', 'running', 'succeeded', 'failed', 'cancelled', 'interrupted'];
export const isTerminal = (status: string) => ['succeeded', 'failed', 'cancelled', 'interrupted'].includes(status);
const object = (v: unknown): any => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('invalid_response'); return v; };
const id = (v: unknown, max = 200): string => { if (typeof v !== 'string' || !v || v.length > max) throw Error('invalid_response'); return v; };
const errorCode = (e: unknown) => e instanceof Error && ['invalid_response', 'invalid_request', 'conflict', 'cursor_expired', 'invalid_cursor', 'not_found', 'closed', 'internal', 'limit', 'view_closed'].includes(e.message) ? e.message : 'desktop_unavailable';
function checkedTask(value: unknown, scope: Scope, expected?: string): Task {
  const v = object(value);
  if (v.projectId !== scope.projectId || v.sessionId !== scope.sessionId || (expected && v.id !== expected)
      || !statuses.includes(v.status) || !(v.errorCode === null || typeof v.errorCode === 'string')) throw Error('invalid_response');
  return { id: id(v.id, 64), ...scope, status: v.status, errorCode: v.errorCode };
}
function checkedSession(value: unknown, projectId: string): Session {
  const v = object(value); if (v.projectId !== projectId) throw Error('invalid_response');
  return { id: id(v.id, 64), title: id(v.title, 100), projectId };
}
const phases = ['working', 'checking', 'continuing', 'verified', 'recovering', 'waiting', 'planning'];
export function eventRows(events: unknown[], after: number, durable: boolean): { rows: Row[]; sequence: number } {
  let sequence = after; const rows: Row[] = [];
  for (const value of events) {
    const event = object(value), p = object(event.payload);
    if (!Number.isSafeInteger(event.sequence) || event.sequence <= sequence || (!durable && event.sequence !== sequence + 1)) throw Error('invalid_response');
    sequence = event.sequence;
    if ((p.phase !== undefined && !phases.includes(p.phase)) || (p.round !== undefined && (!Number.isSafeInteger(p.round) || p.round < 0))) throw Error('invalid_response');
    const meta = { sequence, ...(p.phase !== undefined && { phase: p.phase }), ...(p.round !== undefined && { round: p.round }) };
    if (event.type === 'goal_notice') {
      if (typeof p.message !== 'string' || p.message.length > 4096 || typeof p.errorCode !== 'string' || p.errorCode.length > 80) throw Error('invalid_response');
      rows.push({ role: '目标状态', body: p.message, ...meta });
    } else if (event.type === 'text_delta') {
      if (typeof p.delta !== 'string' || p.delta.length > 4096 || typeof p.truncated !== 'boolean') throw Error('invalid_response');
      rows.push({ role: 'PI 公开文本', body: p.delta + (p.truncated ? ' [截断]' : ''), ...meta });
    } else if (event.type === 'tool_start' || event.type === 'tool_end') {
      id(p.toolCallId);
      if (typeof p.toolName !== 'string' || !/^(read|write|edit|bash|grep|find|ls|other|generate_image|goal_verdict|desktop_[a-z]+)$/.test(p.toolName)
          || (event.type === 'tool_end' && typeof p.isError !== 'boolean')
          || (p.commandPreview !== undefined && (typeof p.commandPreview !== 'string' || p.commandPreview.length > 4096))
          || (p.outputPreview !== undefined && (typeof p.outputPreview !== 'string' || p.outputPreview.length > 4096))) throw Error('invalid_response');
      rows.push({ role: '工具', body: `${event.type} · ${p.toolName}${event.type === 'tool_end' && p.isError ? ' · 错误' : ''}`,
        ...meta, toolCallId: p.toolCallId, toolName: p.toolName, commandPreview: p.commandPreview, outputPreview: p.outputPreview });
    } else if (event.type === 'task_state') {
      if (!statuses.includes(p.status) || !(p.errorCode === null || typeof p.errorCode === 'string')) throw Error('invalid_response');
      rows.push({ role: '状态', body: p.status, ...meta });
    } else throw Error('invalid_response');
  }
  return { rows, sequence };
}

/** Display-only grouping. Keep raw eventRows/cursors unchanged, and never join
 * across pages, tools, task states, goal rounds or verification phases. */
export type HistoryParagraph = Row & { firstSequence?: number };
export function historyParagraphs(rows: readonly Row[]): HistoryParagraph[] {
  const result: HistoryParagraph[] = [];
  for (const row of rows) {
    const last = result.at(-1);
    if (row.role === 'PI 公开文本' && last?.role === row.role && last.phase === row.phase && last.round === row.round) {
      last.body += row.body;
      last.sequence = row.sequence;
    } else result.push({ ...row, firstSequence: row.sequence, key: row.key ?? `history:${row.sequence}` });
  }
  return result;
}

/** Product controller; durable task cursors are independent of bounded viewport rows. */
export class DesktopController {
  projects: Project[] = []; sessions: Session[] = []; projectId = ''; sessionId = '';
  loading = false; error = ''; disposed = false;
  readonly conversations = new Map<string, Conversation>();
  private revision = 0; private request = 0; private creating = false;
  private timers = new Map<Conversation, ReturnType<typeof setTimeout>>();
  private pending = new Set<() => void>();
  private polling = new Set<Conversation>();
  private nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  private transport: DesktopCall; private changed: () => void; private delay: number;
  constructor(transport: DesktopCall, changed: () => void = () => {}, delay = 250) { this.transport = transport; this.changed = changed; this.delay = delay; }
  private emit() { if (!this.disposed) this.changed(); }
  private async call<M extends Method>(method: M, params: Calls[M]['params']): Promise<Calls[M]['result']> {
    if (this.disposed) throw Error('view_closed');
    let cancel!: () => void; let timer: ReturnType<typeof setTimeout>;
    const stopped = new Promise<never>((_, reject) => { cancel = () => reject(Error('view_closed')); timer = setTimeout(() => reject(Error('desktop_unavailable')), 12000); });
    this.pending.add(cancel);
    try { return await Promise.race([this.transport(method, params), stopped]); }
    finally { clearTimeout(timer!); this.pending.delete(cancel); }
  }
  get current() { return this.conversations.get(this.sessionId); }
  private ensure(s: Session) {
    if (!this.conversations.has(s.id)) this.conversations.set(s.id, { scope: { projectId: s.projectId, sessionId: s.id }, rows: [], task: null,
      busy: false, stopping: false, error: '', sequence: 0, cursor: null, drained: true, polls: 0, droppedRows: 0 });
  }
  async start() {
    this.loading = true; this.emit();
    try {
      let offset: number | undefined; const seen = new Set<number>(), projects: Project[] = [];
      do {
        const v = object(await this.call('projects.list', offset === undefined ? {} : { offset }));
        if (!Array.isArray(v.projects) || v.projects.length > 32) throw Error('invalid_response');
        projects.push(...v.projects.map((p: unknown) => ({ id: id(object(p).id, 64), name: id(object(p).name, 255) })));
        offset = v.nextOffset;
        if (offset !== undefined && (!Number.isSafeInteger(offset) || offset < 1 || seen.has(offset))) throw Error('invalid_response');
        if (offset !== undefined) seen.add(offset);
      } while (offset !== undefined);
      if (new Set(projects.map(p => p.id)).size !== projects.length) throw Error('invalid_response');
      this.projects = projects; if (projects[0]) await this.selectProject(projects[0].id);
    } catch (e) { if (!this.disposed) this.error = errorCode(e); }
    finally { this.loading = false; this.emit(); }
  }
  async selectProject(projectId: string) {
    if (this.disposed || !this.projects.some(p => p.id === projectId)) return;
    const revision = ++this.revision; this.projectId = projectId; this.sessionId = ''; this.sessions = []; this.loading = true; this.error = ''; this.emit();
    try {
      const v = object(await this.call('sessions.list', { projectId }));
      if (this.disposed || revision !== this.revision) return;
      if (!Array.isArray(v.sessions) || v.sessions.length > 16) throw Error('invalid_response');
      const sessions = v.sessions.map((s: unknown) => checkedSession(s, projectId));
      if (new Set(sessions.map((s: Session) => s.id)).size !== sessions.length) throw Error('invalid_response');
      this.sessions = sessions; sessions.forEach((s: Session) => this.ensure(s)); this.sessionId = sessions[0]?.id ?? '';
    } catch (e) { if (!this.disposed && revision === this.revision) this.error = errorCode(e); }
    finally { if (revision === this.revision) { this.loading = false; this.emit(); } }
  }
  selectSession(sessionId: string) { if (!this.disposed && this.sessions.some(s => s.id === sessionId)) { this.sessionId = sessionId; this.emit(); } }
  async createSession() {
    if (this.disposed || this.loading || this.creating || !this.projectId) return;
    this.creating = true; const revision = this.revision, projectId = this.projectId; this.loading = true; this.emit();
    try {
      const s = checkedSession(object(await this.call('sessions.create', { projectId, title: `新会话 ${this.sessions.length + 1}` })).session, projectId);
      if (this.disposed || revision !== this.revision) return;
      this.ensure(s); this.sessions.push(s); this.sessionId = s.id;
    } catch (e) { if (!this.disposed && revision === this.revision) this.error = errorCode(e); }
    finally { this.creating = false; if (revision === this.revision) this.loading = false; this.emit(); }
  }
  attach(value: unknown, objective: string) {
    const c = this.current;
    if (this.disposed || !c || typeof objective !== 'string' || !objective.trim()) return false;
    const task = checkedTask(value, c.scope);
    if (isTerminal(task.status) || (c.busy && c.task?.id === task.id && !c.error) || (c.busy && c.task?.id !== task.id)) return false;
    const same = c.task?.id === task.id;
    const timer = this.timers.get(c); if (timer) clearTimeout(timer); this.timers.delete(c);
    if (!same) { c.rows.push({ role: '你', body: objective, key: `user:${task.id}` }); c.cursor = null; c.sequence = 0; }
    Object.assign(c, { task, busy: true, stopping: false, drained: false, error: '' });
    this.emit(); if (!this.polling.has(c)) this.schedule(c, 0);
    return true;
  }
  async submit(text: string, scope?: Scope) {
    const c = scope ? this.conversations.get(scope.sessionId) : this.current;
    if (scope && (!c || c.scope.projectId !== scope.projectId || c.scope.sessionId !== scope.sessionId)) return false;
    if (this.disposed || !c || c.busy || c.error || !text.trim()) return false;
    if (new TextEncoder().encode(text).length > 4096 || text.includes('\0')) { c.error = 'invalid_request'; this.emit(); return false; }
    Object.assign(c, { busy: true, drained: false, sequence: 0, cursor: null, polls: 0, stopping: false });
    c.rows.push({ role: '你', body: text, key: `user:${this.nonce}:${this.request + 1}` }); this.emit();
    try {
      const v = object(await this.call('tasks.submit', { ...c.scope, text, requestId: `${this.nonce}-${++this.request}` }));
      if (this.disposed) return false;
      c.task = checkedTask(v.task, c.scope); if (typeof v.replayed !== 'boolean') throw Error('invalid_response');
      this.emit(); this.schedule(c, 0); return true;
    } catch (e) { this.fail(c, e); return false; }
  }
  private fail(c: Conversation, error: unknown) { if (!this.disposed) { c.error = errorCode(error); c.busy = false; c.stopping = false; this.emit(); } }
  private schedule(c: Conversation, delay: number) {
    if (!this.disposed) this.timers.set(c, setTimeout(() => { this.timers.delete(c); void this.poll(c); }, delay));
  }
  private trim(c: Conversation) {
    const anchor = c.rows.findLast(row => row.role === '你');
    const size = (row: Row) => row.body.length + (row.outputPreview?.length ?? 0) + (row.commandPreview?.length ?? 0);
    let chars = c.rows.reduce((n, row) => n + size(row), 0), dropped = 0;
    while (c.rows.length > 1024 || chars > 1024 * 1024) {
      const index = c.rows[0] === anchor ? 1 : 0;
      if (!c.rows[index]) break;
      chars -= size(c.rows[index]); c.rows.splice(index, 1); dropped++;
    }
    c.droppedRows = (c.droppedRows ?? 0) + dropped;
  }
  private async poll(c: Conversation) {
    if (this.disposed || !c.task || c.error || this.polling.has(c)) return;
    this.polling.add(c);
    const ref: TaskRef = { ...c.scope, taskId: c.task.id };
    try {
      c.polls++;
      const v = object(await this.call('tasks.events', { ...ref, cursor: c.cursor, limit: 100 }));
      if (this.disposed || c.task?.id !== ref.taskId) return;
      const task = checkedTask(v.task, c.scope, ref.taskId);
      if (typeof v.hasMore !== 'boolean' || v.terminal !== isTerminal(task.status) || !Array.isArray(v.events)
          || v.events.length > 100 || (v.hasMore && !v.events.length) || (v.eventProtocol !== undefined && v.eventProtocol !== 'durable-v1')) throw Error('invalid_response');
      const page = eventRows(v.events, c.sequence, v.eventProtocol === 'durable-v1');
      if (v.cursor !== `${ref.taskId}:${page.sequence}`) throw Error('invalid_response');
      for (const row of page.rows) {
        row.key = `${ref.taskId}:${row.sequence}`;
        const previous = c.rows.at(-1);
        if (row.role === 'PI 公开文本' && previous?.role === row.role && previous.phase === row.phase && previous.round === row.round && previous.body.length + row.body.length <= 16384) previous.body += row.body;
        else c.rows.push(row);
      }
      c.sequence = page.sequence; c.cursor = v.cursor; c.task = task; c.drained = v.terminal && !v.hasMore;
      if (c.drained) { c.busy = false; c.stopping = false; }
      this.trim(c); this.emit(); if (!c.drained) this.schedule(c, v.hasMore ? 0 : this.delay);
    } catch (e) { this.fail(c, e); }
    finally { this.polling.delete(c); }
  }
  async stop() {
    const c = this.current; if (this.disposed || !c?.task || isTerminal(c.task.status) || c.stopping) return;
    c.stopping = true; c.busy = true; this.emit();
    try {
      checkedTask(object(await this.call('tasks.cancel', { ...c.scope, taskId: c.task.id })).task, c.scope, c.task.id);
      if (!this.disposed) { c.error = ''; this.emit();
        if (!this.polling.has(c) && !this.timers.has(c)) this.schedule(c, 0);
      }
    }
    catch (e) { this.fail(c, e); }
  }
  dispose() {
    if (this.disposed) return; this.disposed = true; ++this.revision;
    for (const timer of this.timers.values()) clearTimeout(timer); this.timers.clear();
    for (const cancel of this.pending) cancel(); this.pending.clear();
  }
  get diagnostics() { return { timers: this.timers.size, pending: this.pending.size }; }
}
