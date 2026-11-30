import { classifyTaskError } from './errors.mjs';
import { taskTimeout } from './task-policy.mjs';

export class Scheduler {
  #store;
  #run;
  #concurrency;
  #onEvent;
  #queue = [];
  #active = new Map();
  #paths = new Set();
  #terminals = new Map();
  #stopped = false;
  #scheduled = false;
  #heartbeatMs;
  #clock;
  #canComplete;

  constructor({ store, run, concurrency = 4, onEvent = () => {}, heartbeatMs = 15000, clock = () => Date.now(), canComplete = () => true }) {
    if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error('Invalid concurrency');
    if (typeof run !== 'function' || typeof onEvent !== 'function' || typeof canComplete !== 'function') throw new Error('Invalid scheduler callback');
    if (!Number.isSafeInteger(heartbeatMs) || heartbeatMs < 1) throw new Error('Invalid heartbeat interval');
    if (typeof clock !== 'function') throw new Error('Invalid scheduler clock');
    this.#store = store; this.#run = run; this.#concurrency = concurrency; this.#onEvent = onEvent; this.#heartbeatMs = heartbeatMs; this.#clock = clock; this.#canComplete = canComplete;
  }
  #publish(event) {
    try { Promise.resolve(this.#onEvent(event)).catch(() => {}); } catch { /* Observers cannot change task execution. */ }
  }
  #state(id, status, failure) {
    const payload = failure === undefined ? { status } : { status, ...failure };
    const event = this.#store.transaction(() => {
      this.#store.updateTask(id, payload);
      return this.#store.appendEvent(id, 'task_state', payload);
    });
    this.#publish(event);
  }
  isTaskDraining(taskId) { return this.#active.has(taskId); }
  submit({ conversationId, message, timeoutMs, prepare, onCreate, persistentGoal = false }) {
    if (this.#stopped) throw new Error('Scheduler is shut down');
    if (typeof persistentGoal !== 'boolean') throw new Error('Invalid persistent goal flag');
    let event;
    const task = this.#store.transaction(() => {
      prepare?.();
      const task = this.#store.createTask({ conversationId, message, timeoutMs: taskTimeout(timeoutMs) });
      if (persistentGoal) this.#store.setSetting(`scheduler.persistent-goal.${task.id}`, 'true');
      this.#store.addMessage({ conversationId, taskId: task.id, role: 'user', content: message });
      event = this.#store.appendEvent(task.id, 'task_state', { status: 'queued' });
      onCreate?.(task);
      return task;
    });
    this.#queue.push(task.id);
    this.#publish(event);
    this.#schedule();
    return task;
  }
  #schedule() {
    if (this.#scheduled || this.#stopped) return;
    this.#scheduled = true;
    queueMicrotask(() => { this.#scheduled = false; this.#pump(); });
  }
  #pump() {
    // 每个项目一条独立队列（路径锁保证同项目串行、互不等待）；全局并发槽默认 4，
    // 供最多四个项目同时各跑一个任务，超出后新任务在本项目队首等待空闲槽。
    while (!this.#stopped && this.#active.size < this.#concurrency) {
      const index = this.#queue.findIndex(id => {
        const task = this.#store.getTask(id);
        const path = this.#store.getProject(task.projectId).path;
        return !this.#paths.has(path) && ![...this.#terminals.values()].some(lease => lease.path === path);
      });
      if (index < 0) return;
      const [id] = this.#queue.splice(index, 1);
      const task = this.#store.getTask(id);
      const project = this.#store.getProject(task.projectId);
      const conversation = this.#store.getConversation(task.conversationId);
      const entry = { controller: new AbortController(), promise: null };
      this.#paths.add(project.path);
      this.#active.set(id, entry);
      // Defer runner entry until registration, so even synchronous runners are tracked.
      entry.promise = Promise.resolve().then(() => this.#execute(task, project, conversation, entry))
        .finally(() => {
          this.#active.delete(id); this.#paths.delete(project.path); this.#schedule();
        });
    }
  }
  async #execute(task, project, conversation, entry) {
    const { signal } = entry.controller;
    let open = true; let stage = 'running'; let heartbeat;
    // 超时从实际开始执行起算（排队等待不计入）；检查粒度受心跳间隔限制，最大滞后为一个心跳周期。
    const startedAt = this.#clock();
    const persistentGoal = this.#store.getSetting(`scheduler.persistent-goal.${task.id}`) === 'true';
    let timedOut = false;
    const timeoutMessage = `任务执行超过设定上限（${Math.round(task.timeoutMs / 60000)} 分钟），已按设置停止`;
    try {
      if (signal.aborted) { this.#state(task.id, 'cancelled', { errorCode: 'cancelled', stage: 'cancelled' }); return; }
      this.#state(task.id, 'running');
      heartbeat = setInterval(() => {
        if (!open || signal.aborted) return;
        if (!persistentGoal && this.#clock() - startedAt >= task.timeoutMs) {
          timedOut = true;
          entry.controller.abort();
          return;
        }
        const current = this.#store.heartbeatTask(task.id, stage);
        const event = this.#store.appendEvent(task.id, 'task_heartbeat', { stage, heartbeatAt: current.heartbeatAt });
        this.#publish(event);
      }, this.#heartbeatMs);
      heartbeat.unref?.();
      while (true) {
        const result = await this.#run({
          task: this.#store.getTask(task.id), project, conversation, signal,
          emit: (type, payload) => {
            if (!open || signal.aborted) return;
            if (type === 'task_state') throw new Error('Task state events are reserved');
            stage = type.startsWith('tool_') ? 'tool' : type === 'text_delta' || type === 'usage' ? 'model' : stage;
            this.#store.heartbeatTask(task.id, stage);
            const event = this.#store.appendEvent(task.id, type, payload);
            this.#publish(event);
            return event;
          },
        });
        if (signal.aborted) {
          if (timedOut) this.#state(task.id, 'failed', { errorCode: 'timeout', error: timeoutMessage, stage: 'failed' });
          else this.#state(task.id, 'cancelled', { errorCode: 'cancelled', stage: 'cancelled' });
          return;
        }
        if (!result || typeof result.text !== 'string') throw new Error('Invalid runner result');
        let event;
        const committed = this.#store.transaction(() => {
          const allowed = this.#canComplete(this.#store.getTask(task.id), result);
          if (typeof allowed !== 'boolean') throw new Error('Invalid completion guard result');
          if (!allowed) return false;
          this.#store.addMessage({ conversationId: conversation.id, taskId: task.id, role: 'assistant', content: result.text });
          this.#store.updateTask(task.id, { status: 'succeeded', stage: 'completed' });
          event = this.#store.appendEvent(task.id, 'task_state', { status: 'succeeded' });
          return true;
        });
        if (!committed) continue;
        open = false; this.#publish(event); return;
      }
    } catch (error) {
      open = false;
      if (signal.aborted) {
        if (timedOut) this.#state(task.id, 'failed', { errorCode: 'timeout', error: timeoutMessage, stage: 'failed' });
        else this.#state(task.id, 'cancelled', { errorCode: 'cancelled', stage: 'cancelled' });
      }
      else {
        const failure = classifyTaskError(error);
        // 保留原始错误供归因；不再只记录清洗后的中文文案。
        console.error(`[scheduler] task ${task.id} failed with ${failure.code}:`, error?.stack || String(error));
        this.#state(task.id, 'failed', { errorCode: failure.code, error: failure.message, stage: 'failed' });
      }
    } finally { open = false; clearInterval(heartbeat); }
  }
  cancel(taskId) {
    const task = this.#store.getTask(taskId);
    const index = this.#queue.indexOf(taskId);
    if (index >= 0) {
      this.#queue.splice(index, 1);
      this.#state(taskId, 'cancelled', { errorCode: 'cancelled', stage: 'cancelled' });
      this.#schedule();
    } else if (this.#active.has(taskId)) {
      this.#active.get(taskId).controller.abort();
    } else if (task.status === 'queued' || task.status === 'running') {
      throw new Error('Task is not owned by this scheduler');
    }
    return this.#store.getTask(taskId);
  }
  reserveTerminal(projectId, id) {
    if (this.#stopped || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || this.#terminals.has(id) || this.#terminals.size >= 8) return { ok: false, code: 'unavailable' };
    const project = this.#store.getProject(projectId);
    if (this.#paths.has(project.path) || this.#queue.some(id => this.#store.getTask(id).projectId === projectId)) return { ok: false, code: 'workspace_busy' };
    this.#terminals.set(id, { projectId, path: project.path });
    return { ok: true, path: project.path };
  }
  releaseTerminal(id) { this.#terminals.delete(id); this.#schedule(); }
  hasTerminal(projectId) { return [...this.#terminals.values()].some(lease => lease.projectId === projectId); }
  async shutdown({ timeoutMs = 1000 } = {}) {
    if (!Number.isFinite(timeoutMs) || timeoutMs < 0) throw new Error('Invalid shutdown timeout');
    this.#stopped = true;
    for (const id of [...this.#queue]) this.cancel(id);
    for (const entry of this.#active.values()) entry.controller.abort();
    const pending = [...this.#active.values()].map(entry => entry.promise);
    if (!pending.length) return { drained: true };
    let timer;
    try {
      return await Promise.race([
        Promise.allSettled(pending).then(() => ({ drained: true })),
        new Promise(resolve => { timer = setTimeout(() => resolve({ drained: false }), timeoutMs); }),
      ]);
    } finally { clearTimeout(timer); }
  }
}

export default Scheduler;
