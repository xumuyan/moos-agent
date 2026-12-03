import { DatabaseSync } from 'node:sqlite';
import { randomUUID, createHash } from 'node:crypto';
import { realpath, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { summarizeUsage } from './usage.mjs';
import { timelinePayload } from './timeline-view.mjs';

const statuses = new Set(['queued', 'running', 'succeeded', 'failed', 'cancelled', 'interrupted']);
const now = () => new Date().toISOString();
function text(value, label, empty = false) {
  if (typeof value !== 'string' || (!empty && !value.trim())) throw new Error(`Invalid ${label}`);
  return value;
}
const row = value => value ? { ...value } : undefined;

export class Store {
  #db;
  #closed = false;
  #pagedProjects;
  constructor({ dbPath, pagedProjects = false }) {
    this.#pagedProjects = pagedProjects;
    this.#db = new DatabaseSync(dbPath);
    this.#db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, path TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL, createdAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        conversationId TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        message TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('queued','running','succeeded','failed','cancelled','interrupted')),
        createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, error TEXT,
        timeoutMs INTEGER NOT NULL DEFAULT 7200000, heartbeatAt TEXT, stage TEXT NOT NULL DEFAULT 'queued', errorCode TEXT
      );
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        conversationId TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        type TEXT NOT NULL, payload TEXT NOT NULL, createdAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY, conversationId TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        taskId TEXT REFERENCES tasks(id) ON DELETE CASCADE,
        role TEXT NOT NULL, content TEXT NOT NULL, createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS tasks_project_status ON tasks(projectId, status);
      CREATE INDEX IF NOT EXISTS events_task_id ON events(taskId, id);
      CREATE INDEX IF NOT EXISTS messages_conversation ON messages(conversationId);
      CREATE INDEX IF NOT EXISTS tasks_conversation ON tasks(conversationId);
      CREATE INDEX IF NOT EXISTS events_conversation ON events(conversationId);
      CREATE INDEX IF NOT EXISTS events_usage_conversation ON events(conversationId, id) WHERE type = 'usage';
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS usage_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        taskId TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        projectId TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        conversationId TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        providerId TEXT NOT NULL, model TEXT NOT NULL,
        inputTokens INTEGER NOT NULL, outputTokens INTEGER NOT NULL,
        cacheReadTokens INTEGER, cacheWriteTokens INTEGER, reasoningTokens INTEGER,
        totalTokens INTEGER NOT NULL, contextWindow INTEGER,
        costUsd REAL, costSource TEXT, priceVersion TEXT, createdAt TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS usage_created ON usage_records(createdAt);
      CREATE INDEX IF NOT EXISTS usage_conversation_created ON usage_records(conversationId, createdAt);
    `);
    const taskColumns = new Set(this.#all('PRAGMA table_info(tasks)').map(column => column.name));
    if (!taskColumns.has('timeoutMs')) this.#db.exec('ALTER TABLE tasks ADD COLUMN timeoutMs INTEGER NOT NULL DEFAULT 7200000');
    if (!taskColumns.has('heartbeatAt')) this.#db.exec('ALTER TABLE tasks ADD COLUMN heartbeatAt TEXT');
    if (!taskColumns.has('stage')) this.#db.exec("ALTER TABLE tasks ADD COLUMN stage TEXT NOT NULL DEFAULT 'queued'");
    if (!taskColumns.has('errorCode')) this.#db.exec('ALTER TABLE tasks ADD COLUMN errorCode TEXT');
  }
  #one(sql, ...params) { return row(this.#db.prepare(sql).get(...params)); }
  #all(sql, ...params) { return this.#db.prepare(sql).all(...params).map(row); }
  #required(table, id, label) {
    if (typeof id !== 'string' || !id) throw new Error(`${label} not found`);
    const found = this.#one(`SELECT * FROM ${table} WHERE id = ?`, id);
    if (!found) throw new Error(`${label} not found`);
    return found;
  }
  transaction(action) {
    this.#db.exec('BEGIN IMMEDIATE');
    try { const result = action(); this.#db.exec('COMMIT'); return result; }
    catch (error) { this.#db.exec('ROLLBACK'); throw error; }
  }
  getProject(id) { return this.#required('projects', id, 'Project'); }
  getConversation(id) { return this.#required('conversations', id, 'Conversation'); }
  getTask(id) { return this.#required('tasks', id, 'Task'); }
  listProjects() { return this.#all('SELECT * FROM projects ORDER BY rowid'); }
  #checkMetadataBudget(collection, candidate, replaceId) {
    // Paged desktop registries are never sent with the full conversation metadata.
    const metadata = { projects: this.#pagedProjects ? [] : this.listProjects(), conversations: this.#all('SELECT * FROM conversations ORDER BY rowid') };
    if (replaceId) metadata[collection] = metadata[collection].filter(item => item.id !== replaceId);
    metadata[collection].push(candidate);
    if (Buffer.byteLength(JSON.stringify(metadata)) > 192 * 1024) throw new Error('Metadata budget limit reached');
  }
  async addProject(path, { requireCanonical = false } = {}) {
    let canonical;
    try {
      canonical = await realpath(text(path, 'directory'));
      if ((requireCanonical && canonical !== path) || !(await stat(canonical)).isDirectory()) throw new Error();
    } catch { throw new Error('Project directory is unavailable'); }
    const existing = this.#one('SELECT * FROM projects WHERE path = ?', canonical);
    if (existing) return existing;
    const name = basename(canonical) || canonical;
    if (Buffer.byteLength(canonical) > 4096 || Buffer.byteLength(name) > 255) throw new Error('Invalid project directory metadata');
    if (!this.#pagedProjects) {
      if (this.#one('SELECT count(*) AS count FROM projects').count >= 32) throw new Error('Project limit reached');
      this.#checkMetadataBudget('projects', { id: randomUUID(), name, path: canonical, createdAt: now() });
    }
    this.#db.prepare('INSERT OR IGNORE INTO projects VALUES (?, ?, ?, ?)')
      .run(randomUUID(), name, canonical, now());
    return this.#one('SELECT * FROM projects WHERE path = ?', canonical);
  }
  removeProject(id) {
    return this.transaction(() => {
      this.getProject(id);
      if (this.#one("SELECT id FROM tasks WHERE projectId = ? AND status IN ('queued','running') LIMIT 1", id)) {
        throw new Error('Project has active tasks');
      }
      this.#db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    });
  }
  listConversations(projectId) {
    this.getProject(projectId);
    return this.#all('SELECT * FROM conversations WHERE projectId = ? ORDER BY rowid', projectId);
  }
  createConversation(projectId, title = '新会话', id = randomUUID()) {
    this.getProject(projectId); text(title, 'title');
    if (title.length > 200) throw new Error('Invalid title: maximum 200 characters');
    if (this.#one('SELECT count(*) AS count FROM conversations').count >= 128) throw new Error('Conversation limit reached');
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new Error('Invalid conversation ID');
    this.#checkMetadataBudget('conversations', { id, projectId, title, createdAt: now() });
    this.#db.prepare('INSERT INTO conversations VALUES (?, ?, ?, ?)').run(id, projectId, title, now());
    return this.getConversation(id);
  }
  renameConversation({ projectId, conversationId, title }) {
    const conversation = this.getConversation(conversationId);
    if (conversation.projectId !== projectId) throw new Error('Conversation not found in project');
    text(title, 'title');
    title = title.trim();
    if (title.length > 200 || /[\u0000-\u001f\u007f]/.test(title)) throw new Error('Invalid title');
    this.#checkMetadataBudget('conversations', { ...conversation, title }, conversationId);
    this.#db.prepare('UPDATE conversations SET title = ? WHERE id = ?').run(title, conversationId);
    return this.getConversation(conversationId);
  }
  listMessages(conversationId) {
    this.getConversation(conversationId);
    return this.#all('SELECT * FROM messages WHERE conversationId = ? ORDER BY rowid', conversationId);
  }
  addMessage({ conversationId, taskId = null, role, content }) {
    this.getConversation(conversationId);
    if (taskId !== null && this.getTask(taskId).conversationId !== conversationId) throw new Error('Task belongs to another conversation');
    if (!['user', 'assistant', 'system', 'tool'].includes(role)) throw new Error('Invalid role');
    text(content, 'content', true);
    const id = randomUUID();
    this.#db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?)').run(id, conversationId, taskId, role, content, now());
    return this.#one('SELECT * FROM messages WHERE id = ?', id);
  }
  taskAnswer(taskId) {
    this.getTask(taskId);
    return this.#one("SELECT content FROM messages WHERE taskId = ? AND role = 'assistant' ORDER BY rowid DESC LIMIT 1", taskId)?.content;
  }
  createTask({ conversationId, message, timeoutMs = 7200000 }) {
    const conversation = this.getConversation(conversationId); text(message, 'message');
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 600000 || timeoutMs > 86400000) throw new Error('Invalid task timeout');
    const id = randomUUID(), time = now();
    this.#db.prepare(`INSERT INTO tasks
      (id, projectId, conversationId, message, status, createdAt, updatedAt, error, timeoutMs, heartbeatAt, stage, errorCode)
      VALUES (?, ?, ?, ?, 'queued', ?, ?, NULL, ?, NULL, 'queued', NULL)`)
      .run(id, conversation.projectId, conversationId, message, time, time, timeoutMs);
    return this.getTask(id);
  }
  listTasks() { return this.#all('SELECT * FROM tasks ORDER BY rowid DESC'); }
  taskExecutionWindow(taskId) {
    const task = this.getTask(taskId);
    // Only lifecycle rows, never decode the potentially large tool/text history.
    const states = this.#all("SELECT payload, createdAt FROM events WHERE taskId = ? AND type = 'task_state' ORDER BY id LIMIT 2", taskId);
    const start = states.find(row => JSON.parse(row.payload).status === 'running')?.createdAt;
    let end = task.updatedAt, partial = false;
    if (task.status === 'interrupted') {
      const last = this.#one("SELECT payload FROM events WHERE taskId = ? AND type = 'task_state' ORDER BY id DESC LIMIT 1", taskId);
      const recorded = last && JSON.parse(last.payload).lastActiveAt;
      if (typeof recorded === 'string') end = recorded;
      else { end = start; partial = true; }
    }
    return { start, end: task.status === 'running' ? undefined : end, partial };
  }
  latestTask(conversationId) {
    return this.#one('SELECT * FROM tasks WHERE conversationId = ? ORDER BY rowid DESC LIMIT 1', conversationId);
  }
  countActiveTasks() { return this.#one("SELECT count(*) AS count FROM tasks WHERE status IN ('queued','running')").count; }
  updateTask(id, { status, error = null, errorCode = null, stage = status }) {
    this.getTask(id);
    if (!statuses.has(status)) throw new Error('Invalid status');
    if (error !== null) text(error, 'error', true);
    if (errorCode !== null) text(errorCode, 'error code');
    text(stage, 'task stage');
    const time = now();
    this.#db.prepare('UPDATE tasks SET status = ?, error = ?, errorCode = ?, stage = ?, heartbeatAt = ?, updatedAt = ? WHERE id = ?')
      .run(status, error, errorCode, stage, time, time, id);
    return this.getTask(id);
  }
  heartbeatTask(id, stage) {
    const task = this.getTask(id); text(stage, 'task stage');
    if (task.status !== 'running') return task;
    const time = now();
    this.#db.prepare('UPDATE tasks SET heartbeatAt = ?, stage = ?, updatedAt = ? WHERE id = ?').run(time, stage, time, id);
    return this.getTask(id);
  }
  getSetting(key) {
    text(key, 'setting key');
    return this.#one('SELECT value FROM settings WHERE key = ?', key)?.value;
  }
  setSetting(key, value) {
    text(key, 'setting key'); text(value, 'setting value', true);
    this.#db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }
  recordUsage(record) {
    const task = this.getTask(record.taskId);
    if (task.projectId !== record.projectId || task.conversationId !== record.conversationId) throw new Error('Invalid usage ownership');
    text(record.providerId, 'usage provider'); text(record.model, 'usage model');
    if (record.providerId.length > 80 || record.model.length > 200) throw new Error('Invalid usage identity');
    const counter = (value, label, optional = false) => {
      if (optional && value === null) return null;
      if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid usage ${label}`);
      return value;
    };
    const inputTokens = counter(record.inputTokens, 'input');
    const outputTokens = counter(record.outputTokens, 'output');
    const cacheReadTokens = counter(record.cacheReadTokens, 'cache read', true);
    const cacheWriteTokens = counter(record.cacheWriteTokens, 'cache write', true);
    const reasoningTokens = counter(record.reasoningTokens, 'reasoning', true);
    const totalTokens = counter(record.totalTokens, 'total');
    const contextWindow = counter(record.contextWindow, 'context window', true);
    const costUsd = record.costUsd === null ? null : record.costUsd;
    if (costUsd !== null && (typeof costUsd !== 'number' || !Number.isFinite(costUsd) || costUsd < 0)) throw new Error('Invalid usage cost');
    const costSource = record.costSource === null ? null : text(record.costSource, 'usage cost source');
    if ((costUsd === null) !== (costSource === null) || (costSource !== null && !['provider', 'configured'].includes(costSource))) throw new Error('Invalid usage cost source');
    const priceVersion = record.priceVersion === null ? null : text(record.priceVersion, 'usage price version');
    if (priceVersion?.length > 100) throw new Error('Invalid usage price version');
    const createdAt = record.createdAt ?? now();
    if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt))) throw new Error('Invalid usage time');
    const result = this.#db.prepare(`INSERT INTO usage_records
      (taskId, projectId, conversationId, providerId, model, inputTokens, outputTokens, cacheReadTokens,
       cacheWriteTokens, reasoningTokens, totalTokens, contextWindow, costUsd, costSource, priceVersion, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      task.id, task.projectId, task.conversationId, record.providerId, record.model,
      inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens, totalTokens,
      contextWindow, costUsd, costSource, priceVersion, createdAt);
    return this.#one('SELECT * FROM usage_records WHERE id = ?', Number(result.lastInsertRowid));
  }
  #usageRows({ since, providerId, model, projectId, conversationId } = {}) {
    const conditions = [], params = [];
    if (since !== undefined) {
      if (typeof since !== 'string' || !Number.isFinite(Date.parse(since))) throw new Error('Invalid usage range');
      conditions.push('createdAt >= ?'); params.push(since);
    }
    for (const [column, value] of Object.entries({ providerId, model, projectId, conversationId })) {
      if (value === undefined) continue;
      text(value, `usage ${column}`); conditions.push(`${column} = ?`); params.push(value);
    }
    return this.#all(`SELECT * FROM usage_records${conditions.length ? ` WHERE ${conditions.join(' AND ')}` : ''} ORDER BY createdAt, id`, ...params);
  }
  usageSummary(filters = {}) {
    const rows = this.#usageRows(filters);
    const latest = rows.at(-1);
    return { ...summarizeUsage(rows), contextTokens: latest?.totalTokens ?? null,
      contextWindow: latest?.contextWindow ?? null };
  }
  latestUsageContexts() {
    const seen = new Set(), result = [];
    const rows = this.#all('SELECT * FROM usage_records ORDER BY createdAt DESC, id DESC');
    for (const record of rows) {
      if (seen.has(record.conversationId)) continue;
      seen.add(record.conversationId);
      const summary = summarizeUsage([record]);
      result.push({ conversationId: record.conversationId, taskId: record.taskId,
        totalTokens: record.totalTokens, contextWindow: record.contextWindow, cacheHitRate: summary.cacheHitRate });
    }
    return result;
  }
  exportUsage({ limit = 4096, ...filters } = {}) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 4096) throw new Error('Invalid usage export limit');
    const rows = this.#usageRows(filters);
    return { version: 1, exportedAt: now(), truncated: rows.length > limit, records: rows.slice(-limit) };
  }
  clearUsage() {
    return Number(this.#db.prepare('DELETE FROM usage_records').run().changes);
  }
  appendEvent(taskId, type, payload) {
    const task = this.getTask(taskId); text(type, 'event type');
    let json;
    try { json = JSON.stringify(payload); } catch { throw new Error('Invalid event payload'); }
    if (json === undefined) throw new Error('Invalid event payload');
    const result = this.#db.prepare('INSERT INTO events (taskId, projectId, conversationId, type, payload, createdAt) VALUES (?, ?, ?, ?, ?, ?)')
      .run(taskId, task.projectId, task.conversationId, type, json, now());
    const event = this.#one('SELECT * FROM events WHERE id = ?', Number(result.lastInsertRowid));
    return { ...event, payload: JSON.parse(event.payload) };
  }
  publicEventPage(taskId, after = 0, limit = 100) {
    this.getTask(taskId);
    if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw new Error('Invalid public event cursor');
    if (after && !this.#one("SELECT id FROM events WHERE id = ? AND taskId = ? AND type = 'desktop_public'", after, taskId)) throw new Error('Invalid public event cursor');
    const rows = this.#all("SELECT id, payload FROM events WHERE taskId = ? AND id > ? AND type = 'desktop_public' ORDER BY id LIMIT ?", taskId, after, limit + 1);
    const events = []; let bytes = 0;
    for (const row of rows) {
      const event = { ...JSON.parse(row.payload), sequence: row.id };
      const size = Buffer.byteLength(JSON.stringify(event));
      if (size > 64 * 1024) throw new Error('Oversized public event');
      if (events.length >= limit || bytes + size > 64 * 1024) break;
      events.push(event); bytes += size;
    }
    return { events, next: events.at(-1)?.sequence ?? after, hasMore: events.length < rows.length };
  }
  listEvents(taskId, after = 0) {
    if (!Number.isSafeInteger(after) || after < 0) throw new Error('Invalid event cursor');
    if (taskId !== undefined) this.getTask(taskId);
    const events = taskId === undefined
      ? this.#all('SELECT * FROM events WHERE id > ? ORDER BY id', after)
      : this.#all('SELECT * FROM events WHERE taskId = ? AND id > ? ORDER BY id', taskId, after);
    return events.map(event => ({ ...event, payload: JSON.parse(event.payload) }));
  }
  lastTaskEvent(taskId, type) {
    const event = this.#one('SELECT payload FROM events WHERE taskId = ? AND type = ? ORDER BY id DESC LIMIT 1', taskId, type);
    return event && JSON.parse(event.payload);
  }
  taskTimeline({ conversationId, taskTimeline } = {}) {
    this.getConversation(conversationId);
    const task = this.getTask(taskTimeline?.taskId);
    if (task.conversationId !== conversationId) throw new Error('Task not found in conversation');
    const after = taskTimeline.after ?? 0;
    if (!Number.isSafeInteger(after) || after < 0) throw new Error('Invalid task timeline cursor');
    if (after && !this.#one('SELECT id FROM events WHERE taskId = ? AND id = ?', task.id, after)) throw new Error('Invalid task timeline cursor');
    const rows = this.#all(`SELECT id, type, createdAt,
      CASE WHEN length(CAST(payload AS BLOB)) <= 131072 THEN payload ELSE NULL END AS payload
      FROM events WHERE taskId = ? AND id > ? ORDER BY id LIMIT 201`, task.id, after);
    const events = [];
    let nextAfter = after, limited = false, bytes = 0, processed = 0;
    for (const source of rows.slice(0, 200)) {
      if (source.payload === null) { limited = true; nextAfter = source.id; processed++; continue; }
      let payload;
      try { payload = timelinePayload(source.type, JSON.parse(source.payload)); }
      catch { limited = true; nextAfter = source.id; processed++; continue; }
      if (payload !== undefined) {
        const event = { id: String(source.id), taskId: task.id, projectId: task.projectId, conversationId, type: source.type, createdAt: source.createdAt, payload };
        const size = Buffer.byteLength(JSON.stringify(event));
        if (size > 96 * 1024) { limited = true; nextAfter = source.id; processed++; continue; }
        if (bytes + size > 96 * 1024) break;
        events.push(event); bytes += size;
      }
      nextAfter = source.id; processed++;
    }
    return { version: 1, taskId: task.id, projectId: task.projectId, conversationId,
      events, nextAfter, hasMore: rows.length > processed, limited };
  }
  // Transport views only: persisted history and the runner's full-history APIs stay intact.
  snapshotHistory({ conversationId, before = {}, historyRow } = {}) {
    if (!before || typeof before !== 'object' || Array.isArray(before)) throw new Error('Invalid history cursor');
    if ((Object.keys(before).length || historyRow) && !conversationId) throw new Error('History cursor requires conversationId');
    if (conversationId !== undefined) this.getConversation(conversationId);
    const collections = ['messages', 'tasks', 'events'];
    if (Object.keys(before).some(key => !collections.includes(key))) throw new Error('Invalid history cursor');
    const result = { messages: [], tasks: [], events: [], history: { version: 1, pages: [] } };
    const decode = (collection, value) => collection === 'events' ? { ...value, payload: JSON.parse(value.payload) } : value;
    if (historyRow) {
      const { collection, id, offset = 0, revision } = historyRow;
      if (!collections.includes(collection) || !Number.isSafeInteger(offset) || offset < 0) throw new Error('Invalid history row cursor');
      const found = this.#one(`SELECT * FROM ${collection} WHERE id = ? AND conversationId = ?`, id, conversationId);
      if (!found) throw new Error('History row not found in conversation');
      const json = JSON.stringify(decode(collection, found));
      const digest = createHash('sha256').update(json).digest('hex');
      if (offset > 0 && typeof revision !== 'string') throw new Error('History row revision required');
      if (revision !== undefined && revision !== digest) throw new Error('Stale history row revision; restart at offset 0');
      if (offset > json.length) throw new Error('Invalid history row cursor');
      const end = Math.min(json.length, offset + 32768);
      result.history.row = { collection, id, offset, revision: digest, json: json.slice(offset, end), nextOffset: end < json.length ? end : null, totalLength: json.length };
      return result;
    }
    const conversations = conversationId ? [this.getConversation(conversationId)] : this.#all('SELECT * FROM conversations ORDER BY rowid');
    const budget = Math.floor(512 * 1024 / Math.max(1, conversations.length) / 3);
    for (const conversation of conversations) {
      const page = { conversationId: conversation.id };
      for (const collection of collections) {
        let boundary = Number.MAX_SAFE_INTEGER;
        const cursor = before[collection];
        if (cursor !== undefined && cursor !== null) {
          if ((collection === 'events' && (!Number.isSafeInteger(cursor) || cursor < 1)) ||
              (collection !== 'events' && (typeof cursor !== 'string' || !cursor))) throw new Error('Invalid history cursor');
          const found = this.#one(`SELECT rowid AS position FROM ${collection} WHERE id = ? AND conversationId = ?`, cursor, conversation.id);
          if (!found) throw new Error('Invalid history cursor for conversation');
          boundary = found.position;
        }
        const total = this.#one(`SELECT count(*) AS count FROM ${collection} WHERE conversationId = ?`, conversation.id).count;
        const candidates = this.#all(`SELECT rowid AS position, * FROM ${collection} WHERE conversationId = ? AND rowid < ? ORDER BY rowid DESC LIMIT 51`, conversation.id, boundary);
        const selected = [], truncatedRows = [];
        let bytes = 0;
        for (const candidate of candidates.slice(0, 50)) {
          const { position, ...raw } = candidate;
          let value = decode(collection, raw);
          const originalBytes = Buffer.byteLength(JSON.stringify(value));
          const truncated = originalBytes > Math.min(32768, budget / 2);
          if (truncated) {
            // Keep row identity/status and the existing frontend field types.
            value = collection === 'messages' ? { ...raw, content: '' }
              : collection === 'events' ? { ...raw, type: raw.type.slice(0, 100), payload: {} }
              : { ...raw, message: '', error: raw.error === null ? null : '' };
          }
          const size = Buffer.byteLength(JSON.stringify(value)) + (truncated ? 160 : 0);
          if (bytes + size > budget) break;
          bytes += size;
          selected.push(value);
          if (truncated) truncatedRows.push({ id: raw.id, originalBytes, historyRow: { collection, id: raw.id, offset: 0 } });
        }
        page[collection] = { total, hasMore: candidates.length > selected.length,
          before: selected.at(-1)?.id ?? cursor ?? null, truncatedRows,
          requiresScopedPage: candidates.length > 0 && selected.length === 0 };
        result[collection].push(...(collection === 'tasks' ? selected : selected.reverse()));
      }
      result.history.pages.push(page);
    }
    // Active state is independent of terminal history pagination. Reserve at most
    // 128 compact rows (~64 KiB); full fields remain available through historyRow.
    const active = conversationId
      ? this.#all("SELECT * FROM tasks WHERE conversationId = ? AND status IN ('queued','running') ORDER BY rowid DESC", conversationId)
      : this.#all("SELECT * FROM tasks WHERE status IN ('queued','running') ORDER BY rowid DESC");
    for (const task of active) {
      if (result.tasks.some(item => item.id === task.id)) continue;
      const originalBytes = Buffer.byteLength(JSON.stringify(task));
      result.tasks.push({ ...task, message: '', error: task.error === null ? null : '' });
      const page = result.history.pages.find(item => item.conversationId === task.conversationId);
      page.tasks.truncatedRows.push({ id: task.id, originalBytes, historyRow: { collection: 'tasks', id: task.id, offset: 0 } });
    }
    return result;
  }
  interruptUnfinished() {
    return this.transaction(() => {
      const tasks = this.#all("SELECT * FROM tasks WHERE status IN ('queued','running') ORDER BY rowid");
      for (const task of tasks) {
        this.updateTask(task.id, { status: 'interrupted', errorCode: 'host_interrupted', error: '应用或任务宿主中断，任务未自动重放。' });
        this.appendEvent(task.id, 'task_state', { status: 'interrupted', errorCode: 'host_interrupted', error: '应用或任务宿主中断，任务未自动重放。', lastActiveAt: task.heartbeatAt ?? task.updatedAt });
      }
      return tasks.length;
    });
  }
  close() { if (!this.#closed) { this.#db.close(); this.#closed = true; } }
}

export default Store;
