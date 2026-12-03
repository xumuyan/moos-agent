/** N01 trusted desktop launch layer. No listener, UI paths or renderer credentials. */
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises';
import { closeSync, mkdirSync, openSync, statSync, realpathSync, lstatSync, writeSync } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative } from 'node:path';
import { Store } from '../../services/agent/store.mjs';
import { Scheduler } from '../../services/agent/scheduler.mjs';
import { TaskFailure } from '../../services/agent/errors.mjs';
import { desktopCommandPreview } from '../../services/agent/timeline-view.mjs';
import { desktopFixtureModels, startDesktopModelFixture } from './desktop-model-fixture.mjs';

import { readDesktopUsage } from './desktop-usage.mjs';
import { desktopExtensions } from './desktop-extensions.mjs';
import { goalPublicEvents } from './desktop-goal-events.mjs';
import { desktopTaskStatistics } from './desktop-statistics.mjs';
import { workspaceAttachment, workspaceDirectory, workspaceLink, workspacePreview, workspaceReveal } from './desktop-workspace-files.mjs';
import { openDesktopHistory } from './desktop-history.mjs';
import { leaseDesktopProfile, verifyProfileEntry } from './desktop-profile.mjs';
import { readDesktopGoal, saveDesktopGoal, desktopGoalView, runDesktopTeamGoal, clearDesktopGoal } from './desktop-team-goal.mjs';

import { desktopModelServices } from './desktop-model-services.mjs';
import { openImportedHistory } from './desktop-imported-history.mjs';
import { desktopAssetStore, desktopImages } from './desktop-images.mjs';
import { withWorkspaceChanges } from '../../apps/electron/plugin/pi-workspace-changes.js';

function publicTaskFailure(task) {
  if (task.errorCode === 'timeout') {
    const minutes = Math.round(task.timeoutMs / 60000);
    if (task.error === '任务执行超过设定上限（' + minutes + ' 分钟），已按设置停止') {
      return '任务已达到 ' + minutes + ' 分钟时限。';
    }
    return '任务执行超时，已停止。';
  }
  try { const summary = new TaskFailure(task.errorCode).message;
    return typeof task.error === 'string' && task.error.startsWith(summary) ? task.error.slice(0, 1500) : summary; }
  catch { return new TaskFailure('internal').message; }
}

const terminal = new Set(['succeeded', 'failed', 'cancelled', 'interrupted']);
const token = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
class Rejected extends Error { constructor(code) { super(code); this.code = code; } }
const reject = code => { throw new Rejected(code); };
function exact(value, keys) {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype ||
    Object.keys(value).sort().join(',') !== [...keys].sort().join(',')) reject('invalid_request');
}
function title(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100 || /[\x00-\x1f\x7f]/.test(value)) reject('invalid_request');
  return value;
}
const taskView = task => ({ id: task.id, projectId: task.projectId, sessionId: task.conversationId,
  status: task.status, errorCode: task.errorCode, ...(task.status === 'failed' && { errorMessage: publicTaskFailure(task) }) });

async function runDesktopPi(options) {
  options.signal.throwIfAborted();
  // Project and history reads need SQLite, but not the model SDK or its providers.
  const { runPiSdk } = await import('../../packages/pi-runtime/sdk-runtime.mjs');
  options.signal.throwIfAborted();
  return runPiSdk(options);
}
function publicPayload(type, payload, apiKey) {
  if (type === 'task_state') return { status: payload.status, errorCode: payload.errorCode ?? null };
  if (type === 'text_delta' && typeof payload.delta === 'string') return { delta: payload.delta.slice(0, 4096), truncated: payload.delta.length > 4096 };
  if (!['tool_start', 'tool_end'].includes(type)) return undefined;
  const commandPreview = type === 'tool_start' ? desktopCommandPreview(payload, apiKey) : undefined;
  return {
    toolCallId: String(payload.toolCallId ?? '').slice(0, 200),
    toolName: ['read', 'write', 'edit', 'bash', 'grep', 'find', 'ls', 'generate_image'].includes(payload.toolName) || /^desktop_[a-z]+$/.test(payload.toolName) ? payload.toolName : 'other',
    ...(type === 'tool_end' ? { isError: payload.isError === true } : {}),
    ...(commandPreview && { commandPreview }),
  };
}

function revealChatTarget(target) {
  return new Promise((resolve, reject) => {
    execFile('/usr/bin/open', ['-R', target], { timeout: 4000 }, error => error ? reject(error) : resolve());
  });
}

/** Only trusted native code may construct this object. run and revealLink are test seams, never RPC parameters.
 * Projects are realpathed here. Only the trusted AppKit pipe may admit a folder
 * selected in its native panel; it is not an operation exposed with a TSX path.
 * Keep trustedProjects and close outside the renderer; expose only call via a private pipe.
 */
export async function startDesktopHost({ projectNames = ['Desktop A', 'Desktop B'], run = runDesktopPi, liveModels, profileDir, desktopHelperPath, computerHelperPath, workspaceFolders = false, revealLink = revealChatTarget, runGoal = runDesktopTeamGoal } = {}) {
  if (!Array.isArray(projectNames) || projectNames.length < 1) throw new Error('Invalid trusted registry');
  projectNames.forEach(title);
  const lease = profileDir === undefined ? null : await leaseDesktopProfile(profileDir);
  const canAdopt = workspaceFolders === true && !!lease && !liveModels;
  const root = lease ? profileDir : await mkdtemp(join(tmpdir(), 'muma-n01-desktop-'));
  const fresh = lease?.fresh ?? true;
  const release = () => lease ? lease.close() : rm(root, { recursive: true, force: true });
  let store, history, imported, fixture, scheduler, closing, closed = false;
  const journals = new Map(), requests = new Map(), trustedProjects = [];
  const attachments = desktopImages(reject);
  try {
    const dataDir = join(root, 'data');
    const dbPath = join(dataDir, 'desktop.sqlite');
    const assetStore = desktopAssetStore(dataDir);
    if (fresh) {
      await mkdir(dataDir, { mode: 0o700 });
      if (lease) await writeFile(dbPath, '', { flag: 'wx', mode: 0o600 });
    } else {
      await verifyProfileEntry(dataDir, true);
      if (!(await verifyProfileEntry(dbPath, false)).size) throw new Error('Missing isolated desktop database');
      for (const suffix of ['-wal', '-shm']) {
        try { await verifyProfileEntry(dbPath + suffix, false); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
    store = new Store({ dbPath, pagedProjects: true });
    const saved = store.listProjects();
    const inside = (parent, child) => {
      const rel = relative(parent, child);
      return rel !== '..' && !rel.startsWith('../') && !isAbsolute(rel);
    };
    const privateOverlap = path => inside(root, path) || inside(path, root);
    const savedWorkspace = p => ({ id: p.id, name: p.name, path: p.path, workspaceLabel: p.name });
    const registryRow = p => {
      title(p.name);
      if (!token(p.id) || !isAbsolute(p.path) || p.path.includes('\0')) throw new Error('Invalid desktop project registry');
      return savedWorkspace(p);
    };
    const migrated = !!lease && !fresh && store.getSetting('desktop.workspaceMigration') === '1';
    if (migrated) {
      if (!saved.length) throw new Error('Invalid migrated project registry');
      for (const p of saved) trustedProjects.push(registryRow(p));
    } else if (!fresh && (saved.length < projectNames.length || (!canAdopt && saved.length !== projectNames.length))) {
      throw new Error('Invalid isolated desktop project registry');
    }
    for (const [index, name] of (migrated ? [] : projectNames).entries()) {
      const workspaceLabel = `workspace-${index}`;
      const path = join(root, workspaceLabel);
      if (fresh) await mkdir(path, { mode: 0o700 });
      else await verifyProfileEntry(path, true);
      const project = fresh ? await store.addProject(await realpath(path)) : saved[index];
      if (!fresh && (project.path !== path || !store.listConversations(project.id).length)) {
        throw new Error('Invalid isolated desktop project registry');
      }
      trustedProjects.push({ id: project.id, name, path: project.path, workspaceLabel });
      if (fresh) store.createConversation(project.id, '新会话');
    }
    if (canAdopt && !fresh && !migrated) {
      for (const p of saved.slice(projectNames.length)) {
        if (privateOverlap(p.path)) throw new Error('Invalid adopted project registry');
        trustedProjects.push(registryRow(p));
      }
    }
    const projectView = ({ id, name, path }) => ({ id, name, ...(canAdopt && { path }) });
    let adoption;
    function requireWorkspace(path) {
      try { if (realpathSync(path) === path && statSync(path).isDirectory()) return; }
      catch { /* File system details stay in the Host. */ }
      reject('not_found');
    }
    async function adoptFolder(path) {
      let canonical;
      try { canonical = await realpath(path); }
      catch { reject('not_found'); }
      if (closed) reject('closed');
      requireWorkspace(canonical);
      if (Buffer.byteLength(canonical) > 4096 || /[\x00-\x1f\x7f]/.test(canonical)) reject('invalid_request');
      const known = trustedProjects.find(p => p.path === canonical);
      if (known) { if (workspaceArchived(known.id)) reject('conflict'); return { project: projectView(known) }; }
      if (privateOverlap(canonical)) reject('invalid_request');
      title(basename(canonical));
      const added = savedWorkspace(await store.addProject(canonical, { requireCanonical: true }));
      trustedProjects.push(added);
      return { project: projectView(added) };
    }
    if (!fresh) store.interruptUnfinished();
    if (lease && !liveModels) {
      history = openDesktopHistory(dbPath);
      imported = await openImportedHistory(root);
    }
    const importedProject = !migrated && imported && (trustedProjects.find(p => p.id === store.getSetting('desktop.imported.project')) ?? trustedProjects[0]);
    const importedSessions = importedProject ? imported.list() : [];
    function historicalSessions(projectId, archived) {
      return projectId === importedProject?.id ? { imported: importedSessions.filter(s => Boolean(s.archived) === archived) } : {};
    }
    if (!liveModels && !migrated) fixture = await startDesktopModelFixture({ restartCheck: !!lease });
    const catalog = liveModels?.catalog ?? { options: desktopFixtureModels, defaultId: desktopFixtureModels[0].id };
    const modelServices = history && desktopModelServices(root, migrated ? [] : desktopFixtureModels);
    function executionSettings() {
      const saved = JSON.parse(store.getSetting('desktop.execution') ?? '{}');
      return { mode: saved.mode === 'danger-full-access' ? saved.mode : 'workspace-write',
        desktopEnabled: extensions.enabled(), desktopAvailable: extensions.available() };
    }
    const extensions = desktopExtensions({ store, dataDir, computerHelperPath, project });
    const directory = () => modelServices ? modelServices.catalog() : catalog;
    const metadata = id => JSON.parse(store.getSetting(`desktop.session.${id}`) ?? '{}');
    const saveMetadata = (id, value) => store.setSetting(`desktop.session.${id}`, JSON.stringify(value));
    function workspaceArchived(id) {
      const raw = store.getSetting(`desktop.workspace.archive.${id}`);
      if (raw === undefined || raw === null) return false;
      const value = JSON.parse(raw);
      if (!value || typeof value.archived !== 'boolean') throw Error('Invalid workspace archive metadata');
      return value.archived;
    }
    function sessionList(projectId, trusted, archived = false) {
      return store.listConversations(projectId).filter(s => (metadata(s.id).archived === true) === archived)
        .sort((a, b) => Number(!!metadata(b.id).pinned) - Number(!!metadata(a.id).pinned))
        .map(s => sessionView(s, trusted));
    }
    const taskRecord = id => JSON.parse(store.getSetting('desktop.task.' + id) ?? 'null');
    function taskAssets(id) {
      return (taskRecord(id)?.assets ?? []).map(({ name, mime, bytes }, index) => ({ id: index, taskId: id, name, mime, bytes }));
    }
    async function addFiles(projectPath, taskId, items) {
      if (!items.length) return [];
      const folder = join(projectPath, '.moos-uploads');
      await mkdir(folder, { recursive: true, mode: 0o700 });
      if (!lstatSync(folder).isDirectory() || realpathSync(folder) !== folder) throw new TaskFailure('invalid_request');
      return Promise.all(items.map(async (item, index) => {
        const name = `${taskId}-${index + 1}-${item.name}`;
        await writeFile(join(folder, name), Buffer.from(item.data, 'base64'), { flag: 'wx', mode: 0o600 });
        return `.moos-uploads/${name}`;
      }));
    }
    scheduler = new Scheduler({ store, concurrency: history ? 4 : 2, canComplete(task, result) {
      const active = journals.get(task.id)?.goal;
      if (!active) return true;
      const current = readDesktopGoal(store, task.conversationId);
      return current?.id === active.id && (current.revision ?? 0) === result.goalRevision && current.phase === 'verified';
    }, run: async options => {
      const journal = journals.get(options.task.id);
      const { modelId, reasoningEffort, goal, configured, policy } = journal;
      if (canAdopt) {
        try { requireWorkspace(options.project.path); }
        catch { throw new TaskFailure('invalid_request'); }
      }
      const input = journal.assets?.map(assetStore.payload) ?? [];
      const images = input.filter(item => item.type === 'image').map(({ name, ...item }) => item);
      const paths = journal.savedPaths ?? await addFiles(options.project.path, options.task.id, input.filter(item => item.type === 'file'));
      journal.savedPaths = paths;
      const text = paths.length ? (journal.originalText ?? options.task.message) +
        '\n\n本轮附件已保存到工作区，请按任务需要读取以下路径：\n' + JSON.stringify(paths) :
        journal.originalText ?? options.task.message;
      const entry = configured ?? (liveModels ? liveModels.routes.get(modelId) : { apiKey: fixture.apiKey,
        provider: { id: 'n01-desktop-fixture', name: 'Desktop local fixture', baseUrl: fixture.baseUrl,
          model: modelId, api: 'openai-completions', contextWindow: 64000, maxTokens: 2048, imageInput: modelId === 'fixture-alternate' } });
      const imageGen = modelServices?.imageConfig() ?? null;
      const allowedTools = liveModels ? ['read', 'write', 'edit', 'ls', 'bash'] : ['read', 'write', 'bash'];
      if (imageGen) allowedTools.push('generate_image');
      const execution = { ...options, task: { ...options.task, text }, retry: !!journal.originalText,
        provider: { ...entry.provider, thinkingLevel: reasoningEffort ?? 'off' }, apiKey: entry.apiKey, dataDir, imageGen, images,
        fork: metadata(options.conversation.id).fork ? { history: store.listMessages(options.conversation.id)
          .filter(m => m.taskId === null && ['user', 'assistant'].includes(m.role))
          .map(m => ({ role: m.role, text: m.content, timestamp: Date.parse(m.createdAt) })) } : undefined,
        permissions: { getMode: () => policy.mode },
        ...(extensions.available() && { desktop: { helperPath: computerHelperPath, mode: 'background', isEnabled: extensions.enabled } }),
        sessionPolicy: { allowedTools, allowDesktopTools: policy.desktopEnabled } };
      try {
        const execute = async () => {
          if (!goal) return run(execution);
          const answer = await runGoal(execution, goal, patch => {
          Object.assign(goal, patch);
          saveDesktopGoal(store, options.conversation.id, goal);
          });
          return { ...answer, goalRevision: answer.goalRevision ?? goal.revision ?? 0 };
        };
        if (!history) return await execute();
        return await withWorkspaceChanges(options.project.path, options.signal, execute, changes => {
          journal.changes = { files: changes.files.slice(0, 100).filter(f => f.path.length <= 400),
            limited: changes.limited || changes.files.length > 100 || changes.files.some(f => f.path.length > 400) };
          store.setSetting('desktop.changes.' + options.task.id, JSON.stringify(journal.changes));
        });
      } catch (error) {
        if (options.signal.aborted) throw new TaskFailure('cancelled');
        // Preserve only known, sanitized PI failure codes; never forward an upstream error body.
        if (error instanceof TaskFailure) throw new TaskFailure(error.code, error.providerMessage);
        throw new TaskFailure('internal');
      } finally { if (!goal) journal.configured = undefined; }
    }, onEvent: event => {
      const journal = journals.get(event.taskId);
      if (event.type === 'task_state' && terminal.has(event.payload.status)) {
        journal.ended = true;
        journal.configured = undefined;
      }
      journal.statistics.observe(event);
      if (journal.goal || history) {
        if (journal.goal && event.type === 'task_state' && event.payload.status === 'succeeded') {
          const answer = store.taskAnswer(event.taskId);
          if (typeof answer === 'string') for (const item of goalPublicEvents('text_delta', { delta: answer, phase: 'verified', round: journal.goal.round })) store.appendEvent(event.taskId, 'desktop_public', item);
        }
        for (const item of goalPublicEvents(event.type, event.payload, journal.configured?.apiKey ?? liveModels?.routes.get(journal.modelId)?.apiKey)) {
          store.appendEvent(event.taskId, 'desktop_public', item);
        }
        return;
      }
      const payload = publicPayload(event.type, event.payload, journal.configured?.apiKey ?? liveModels?.routes.get(journal.modelId)?.apiKey);
      if (!payload) return;
      const item = { sequence: ++journal.last, type: event.type, payload };
      const bytes = Buffer.byteLength(JSON.stringify(item));
      journal.events.push({ item, bytes }); journal.bytes += bytes;
      while (journal.events.length > 4096 || journal.bytes > 1024 * 1024) {
        const removed = journal.events.shift(); journal.bytes -= removed.bytes; journal.floor = removed.item.sequence;
      }
    } });
    function project(id) {
      const found = trustedProjects.find(p => p.id === id); if (!found) reject('not_found'); return found;
    }
    function session(projectId, sessionId) {
      project(projectId);
      let found; try { found = store.getConversation(sessionId); } catch { reject('not_found'); }
      if (found.projectId !== projectId) reject('not_found'); return found;
    }
    function draftScope(params) {
      if (!history || params.draft !== true || (typeof params.sessionId !== 'string' || !/^draft-[a-z0-9-]{12,58}$/.test(params.sessionId))) reject('invalid_request');
      return project(params.projectId);
    }
    function requireUnsaved(id) {
      try { store.getConversation(id); }
      catch { return; }
      reject('conflict');
    }
    function task(params) {
      session(params.projectId, params.sessionId);
      let found; try { found = store.getTask(params.taskId); } catch { reject('not_found'); }
      if (found.projectId !== params.projectId || found.conversationId !== params.sessionId) reject('not_found'); return found;
    }
    function backgroundTasks() {
      return [...journals.keys()].flatMap(id => {
        const row = store.getTask(id);
        if (terminal.has(row.status)) return [];
        const entry = project(row.projectId);
        return [{ ...taskView(row), projectName: entry.name,
          sessionTitle: store.getConversation(row.conversationId).title, createdAt: row.createdAt }];
      });
    }
    function sessionView(s, trusted) {
      return { id: s.id, projectId: s.projectId, title: s.title,
        preview: { workspaceLabel: trusted.workspaceLabel, ...(history && { workspacePath: trusted.path }), createdAt: s.createdAt },
        ...(metadata(s.id).pinned && { pinned: true }) };
    }
    function dispatch(method, p) {
      switch (method) {
        case 'projects.list': {
          exact(p, Object.hasOwn(p ?? {}, 'offset') ? ['offset'] : []);
          const offset = Object.hasOwn(p, 'offset') ? p.offset : 0;
          if (!Number.isSafeInteger(offset) || offset < 0 || offset > trustedProjects.length) reject('invalid_request');
          // Stable append-only order; keep even maximum-length paths inside the native pipe frame.
          const pageSize = 32;
          const visible = (importedProject ? [importedProject, ...trustedProjects.filter(p => p !== importedProject)] : trustedProjects)
            .filter(p => !workspaceArchived(p.id));
          const projects = visible.slice(offset, offset + pageSize).map(projectView);
          const end = offset + projects.length;
          return { projects, ...(end < visible.length && { nextOffset: end }),
            ...(canAdopt && { workspaceFolders: true }), models: directory(), ...(migrated && { workspaceMigration: true }), ...(history ? { teamGoals: true, desktopManagement: true, backgroundTasks: true, workspaceArchive: true, desktopSkills: true, computerUsePlugin: true } : {}),
          };
        }
        case 'projects.adopt': {
          if (!canAdopt) reject('unsupported_method');
          exact(p, ['path']);
          if (typeof p.path !== 'string' || !isAbsolute(p.path) || /[\x00-\x1f\x7f]/.test(p.path) || Buffer.byteLength(p.path) > 4096) reject('invalid_request');
          if (adoption) reject('conflict');
          adoption = adoptFolder(p.path).finally(() => { adoption = undefined; });
          return adoption;
        }
        case 'sessions.list': {
          const opening = canAdopt && Object.hasOwn(p ?? {}, 'forDraft');
          exact(p, ['projectId', ...(opening ? ['forDraft'] : [])]);
          const trusted = project(p.projectId);
          if (opening) {
            if (p.forDraft !== true) reject('invalid_request');
            requireWorkspace(trusted.path);
          }
          return { sessions: sessionList(p.projectId, trusted), ...historicalSessions(p.projectId, false) };
        }
        case 'sessions.create': {
          exact(p, ['projectId', 'title']); const trusted = project(p.projectId); title(p.title);
          if (sessionList(p.projectId, trusted).length >= 16) reject('limit');
          return { session: sessionView(store.createConversation(p.projectId, p.title), trusted) };
        }
        case 'sessions.manage': {
          if (!history) reject('unsupported_method');
          if (p?.action === 'listArchivedProjects') {
            exact(p, ['action', 'offset']);
            const archived = trustedProjects.filter(item => workspaceArchived(item.id));
            if (!Number.isSafeInteger(p.offset) || p.offset < 0 || p.offset > archived.length) reject('invalid_request');
            const page = archived.slice(p.offset, p.offset + 32);
            return { sessions: [], archivedProjects: page.map(projectView), ...(p.offset + page.length < archived.length && { nextOffset: p.offset + page.length }) };
          }
          if (p?.action === 'archiveProject' || p?.action === 'restoreProject') {
            exact(p, ['action', 'projectId']);
            const trusted = project(p.projectId);
            // Hiding a workspace never edits conversation metadata or scheduler state.
            workspaceArchived(trusted.id); // Reject corrupt state rather than resetting it.
            store.setSetting(`desktop.workspace.archive.${trusted.id}`, JSON.stringify({ archived: p.action === 'archiveProject' }));
            return { sessions: [] };
          }
          if (p?.action === 'updateGoal') {
            exact(p, ['action', 'projectId', 'sessionId', 'goalId', 'revision', 'text']);
            session(p.projectId, p.sessionId);
            if (!token(p.goalId) || !Number.isSafeInteger(p.revision) || p.revision < 0 ||
                typeof p.text !== 'string' || !p.text.trim() || p.text.includes('\0') || Buffer.byteLength(p.text) > 4096) reject('invalid_request');
            const current = readDesktopGoal(store, p.sessionId);
            if (!current || current.id !== p.goalId) reject('not_found');
            if ((current.revision ?? 0) !== p.revision || desktopGoalView(store, current).status === 'completed') reject('conflict');
            if (current.objective === p.text) return { sessions: sessionList(p.projectId, project(p.projectId)),
              goalUpdated: false, teamGoal: desktopGoalView(store, current) };
            if (p.revision === Number.MAX_SAFE_INTEGER) reject('limit');
            const next = { ...current, initialObjective: current.initialObjective ?? current.objective,
              objective: p.text, revision: p.revision + 1, idleRounds: 0, checks: [],
              lastGap: '目标已更新，当前轮次收尾后将按最新完整目标继续并重新验收。',
              detailVersion: (current.detailVersion ?? 0) + 1 };
            store.transaction(() => {
              store.addMessage({ conversationId: p.sessionId, taskId: current.taskId, role: 'user', content: '更新目标：\n' + p.text });
              saveDesktopGoal(store, p.sessionId, next);
              const notice = { phase: next.phase, round: next.round, errorCode: 'goal_updated', message: next.lastGap };
              store.appendEvent(current.taskId, 'goal_notice', notice);
              if (store.getSetting('desktop.events-version.' + current.taskId) === '1') {
                for (const item of goalPublicEvents('goal_notice', notice)) store.appendEvent(current.taskId, 'desktop_public', item);
              }
            });
            const active = journals.get(current.taskId)?.goal;
            if (active?.id === next.id) Object.assign(active, next);
            return { sessions: sessionList(p.projectId, project(p.projectId)), goalUpdated: true, teamGoal: desktopGoalView(store, next) };
          }
          if (p?.action === 'clearGoal') {
            exact(p, ['action', 'projectId', 'sessionId']); session(p.projectId, p.sessionId);
            const current = readDesktopGoal(store, p.sessionId);
            if (current && (['queued', 'running'].includes(store.getTask(current.taskId).status) || scheduler.isTaskDraining(current.taskId))) reject('conflict');
            clearDesktopGoal(store, p.sessionId);
            return { sessions: sessionList(p.projectId, project(p.projectId)) };
          }
          if (p?.action === 'importedPage') {
            exact(p, ['action', 'projectId', 'sessionId', 'before']);
            if (!imported) reject('unsupported_method');
            if (p.projectId !== importedProject?.id) reject('not_found');
            if (!token(p.sessionId) || (p.before !== null && (!Number.isSafeInteger(p.before) || p.before < 1))) reject('invalid_request');
            return { sessions: [], importedPage: imported.page(p.sessionId, p.before) ?? reject('not_found') };
          }
          if (p?.action === 'importedAsset') {
            exact(p, ['action', 'projectId', 'sessionId', 'assetId', 'offset', 'reveal']);
            if (!imported) reject('unsupported_method');
            const archiveId = migrated ? metadata(session(p.projectId, p.sessionId).id).archiveId : p.sessionId;
            if (!archiveId || (!migrated && p.projectId !== importedProject?.id)) reject('not_found');
            if (!token(p.sessionId) || !Number.isSafeInteger(p.assetId) || p.assetId < 1 ||
                !Number.isSafeInteger(p.offset) || p.offset < 0 || typeof p.reveal !== 'boolean') reject('invalid_request');
            return { sessions: [], asset: imported.asset(archiveId, p.assetId, p.offset, p.reveal) ?? reject('not_found') };
          }
          if (p?.action === 'taskAsset') {
            exact(p, ['action', 'projectId', 'sessionId', 'taskId', 'assetId', 'offset', 'reveal']);
            const found = task(p);
            if (!Number.isSafeInteger(p.assetId) || p.assetId < 0 || typeof p.reveal !== 'boolean') reject('invalid_request');
            const item = taskRecord(found.id)?.assets?.[p.assetId];
            if (!item) reject('not_found');
            try {
              if (!p.reveal) return { sessions: [], asset: assetStore.chunk(item, p.offset) };
              const child = spawn('/usr/bin/open', ['-R', assetStore.reveal(item)], { stdio: 'ignore' });
              child.on('error', () => {});
              child.unref();
              return { sessions: [] };
            } catch { reject('not_found'); }
          }
          if (p?.action === 'messageText') {
            exact(p, ['action', 'projectId', 'sessionId', 'messageId', 'offset']);
            session(p.projectId, p.sessionId);
            if (!token(p.messageId) || !Number.isSafeInteger(p.offset) || p.offset < 0) reject('invalid_request');
            return { sessions: [], messageText: history.message(p.sessionId, p.messageId, p.offset) ?? reject('not_found') };
          }
          if (p?.action === 'workspaceLink') {
            exact(p, ['action', 'projectId', 'sessionId', 'href']);
            session(p.projectId, p.sessionId);
            let target;
            try { target = workspaceLink(project(p.projectId).path, p.href); }
            catch (error) { reject(error.message === 'invalid_request' ? 'invalid_request' : 'not_found'); }
            return revealLink(target).then(() => ({ sessions: [] }), () => reject('internal'));
          }
          if (['workspaceDirectory', 'workspacePreview', 'workspaceReveal', 'workspaceAttachment'].includes(p?.action)) {
            const listing = p.action === 'workspaceDirectory', attach = p.action === 'workspaceAttachment';
            exact(p, ['action', 'projectId', 'sessionId', 'path', ...(listing || attach ? ['offset'] : []),
              ...(attach && Object.hasOwn(p, 'draft') ? ['draft'] : [])]);
            if (attach && Object.hasOwn(p, 'draft')) draftScope(p);
            else session(p.projectId, p.sessionId);
            const root = project(p.projectId).path;
            try {
              if (attach) return { sessions: [], attachment: workspaceAttachment(root, p.path, p.offset) };
              if (listing) return { sessions: [], directory: workspaceDirectory(root, p.path, p.offset) };
              if (p.action === 'workspacePreview') return { sessions: [], file: workspacePreview(root, p.path) };
              const child = spawn('/usr/bin/open', ['-R', workspaceReveal(root, p.path)], { stdio: 'ignore' });
              child.on('error', () => {});
              child.unref();
              return { sessions: [] };
            } catch (error) { reject(error.message === 'invalid_request' ? 'invalid_request' : 'not_found'); }
          }
          if (p?.action === 'exportLog') {
            exact(p, ['action', 'projectId', 'sessionId']);
            session(p.projectId, p.sessionId);
            const root = project(p.projectId).path;
            const folder = join(root, '.moos-logs');
            try {
              workspaceReveal(root, '');
              mkdirSync(folder, { recursive: true, mode: 0o700 });
              if (!lstatSync(folder).isDirectory() || realpathSync(folder) !== folder) reject('not_found');
              const name = 'session-' + p.sessionId + '-' + randomUUID().slice(0, 8) + '.log';
              const fd = openSync(join(folder, name), 'wx', 0o600);
              try {
                writeSync(fd, '沐码会话执行日志\n');
                for (const row of history.log(p.sessionId)) {
                  writeSync(fd, JSON.stringify(row) + '\n');
                }
              } finally { closeSync(fd); }
              return { sessions: [], logFile: '.moos-logs/' + name };
            } catch { reject('internal'); }
          }
          if (p?.action === 'trajectoryTasks') {
            exact(p, ['action', 'projectId', 'sessionId']);
            session(p.projectId, p.sessionId);
            return { sessions: [], trajectoryTasks: history.tasks(p.sessionId) };
          }
          if (p?.action === 'trajectoryEvents') {
            exact(p, ['action', 'projectId', 'sessionId', 'taskId', 'after']);
            session(p.projectId, p.sessionId);
            if (!token(p.taskId) || !Number.isSafeInteger(p.after) || p.after < 0) reject('invalid_request');
            try {
              const page = store.taskTimeline({ conversationId: p.sessionId, taskTimeline: { taskId: p.taskId, after: p.after } });
              return { sessions: [], trajectory: {
                events: page.events.flatMap(event => {
                  if (!['tool_start', 'tool_end'].includes(event.type)) return [];
                  const { toolName, name, commandLabel, isError } = event.payload;
                  return [{ id: event.id, phase: event.type === 'tool_start' ? 'start' : 'end',
                    label: commandLabel ?? toolName ?? name ?? '工具', error: isError === true, time: event.createdAt }];
                }), next: page.nextAfter, more: page.hasMore, limited: page.limited } };
            } catch { reject('not_found'); }
          }
          if (p?.action === 'backgroundTasks') {
            exact(p, ['action']);
            return { sessions: [], background: backgroundTasks() };
          }
          if (p?.action === 'listArchived') {
            exact(p, ['projectId', 'action']);
            return { sessions: sessionList(p.projectId, project(p.projectId), true), ...historicalSessions(p.projectId, true) };
          }
          const fields = ['projectId', 'sessionId', 'action'];
          exact(p, p?.action === 'rename' ? [...fields, 'title'] : fields);
          const source = session(p.projectId, p.sessionId), trusted = project(p.projectId);
          const state = metadata(source.id);
          if (p.action === 'restore') {
            const active = sessionList(p.projectId, trusted);
            if (!state.archived) return { sessions: active, selectedId: source.id };
            if (active.length >= 16) reject('limit');
            saveMetadata(source.id, { ...state, archived: false });
            return { sessions: sessionList(p.projectId, trusted), selectedId: source.id };
          }
          if (state.archived) reject('not_found');
          if (p.action === 'reveal') {
            const child = spawn('/usr/bin/open', ['-R', trusted.path], { stdio: 'ignore' });
            child.on('error', () => {});
            child.unref();
            return { sessions: sessionList(p.projectId, trusted) };
          }
          if (p.action === 'rename') {
            store.renameConversation({ projectId: p.projectId, conversationId: source.id, title: title(p.title).trim() });
          } else if (p.action === 'pin') {
            saveMetadata(source.id, { ...state, pinned: !state.pinned });
          } else if (p.action === 'archive' || p.action === 'fork') {
            if (['queued', 'running'].includes(store.latestTask(source.id)?.status)) reject('conflict');
            if (p.action === 'archive') {
              saveMetadata(source.id, { ...state, archived: true });
            } else {
              if (sessionList(p.projectId, trusted).length >= 16) reject('limit');
              const messages = store.listMessages(source.id).filter(m => ['user', 'assistant'].includes(m.role));
              const fork = store.transaction(() => {
                const created = store.createConversation(p.projectId, source.title.slice(0, 95) + '（分支）');
                for (const m of messages) store.addMessage({ conversationId: created.id, role: m.role, content: m.content });
                saveMetadata(created.id, { fork: true });
                return created;
              });
              return { sessions: sessionList(p.projectId, trusted), selectedId: fork.id };
            }
          } else reject('invalid_request');
          return { sessions: sessionList(p.projectId, trusted) };
        }
        case 'models.manage': {
          if (history && extensions.accepts(p?.action)) return extensions.dispatch(p);
          if (!modelServices) reject('unsupported_method');
          if (p?.action === 'execution-status') {
            exact(p, ['action']);
            return { execution: executionSettings() };
          }
          if (p?.action === 'execution-permissions') {
            exact(p, ['action']);
            if (!computerHelperPath) return { desktopPermissions: { status: 'unavailable' } };
            return extensions.status().then(status => ({ desktopPermissions: status.permissions ? { status: 'ready', ...status.permissions } : { status: status.available ? 'unknown' : 'unavailable' } }));
          }
          if (p?.action === 'execution-save') {
            exact(p, ['action', 'mode', 'desktopEnabled']);
            if (!['workspace-write', 'danger-full-access'].includes(p.mode) || typeof p.desktopEnabled !== 'boolean' ||
                (p.desktopEnabled && !extensions.available())) reject('invalid_request');
            store.setSetting('desktop.computer-plugin', JSON.stringify({ enabled: p.desktopEnabled }));
            if (!p.desktopEnabled && computerHelperPath) return import('../../packages/pi-runtime/computer-tools.mjs').then(async ({ stopComputerTools }) => { await stopComputerTools(computerHelperPath); store.setSetting('desktop.execution', JSON.stringify({ mode: p.mode, desktopEnabled: false })); return { execution: executionSettings() }; });
            store.setSetting('desktop.execution', JSON.stringify({ mode: p.mode, desktopEnabled: p.desktopEnabled }));
            return { execution: executionSettings() };
          }
          if (p?.action === 'image-status') {
            exact(p, ['action']);
            return { imageSettings: modelServices.imageStatus() };
          }
          if (p?.action === 'image-save') {
            exact(p, ['action', 'enabled', 'baseUrl', 'model', 'apiKey']);
            if (typeof p.enabled !== 'boolean' || [p.baseUrl, p.model, p.apiKey].some(value => typeof value !== 'string')) reject('invalid_request');
            try { return { imageSettings: modelServices.saveImage(p) }; }
            catch { reject('invalid_request'); }
          }
          if (p?.action === 'image-test') {
            exact(p, ['action', 'baseUrl', 'apiKey']);
            if (typeof p.baseUrl !== 'string' || typeof p.apiKey !== 'string') reject('invalid_request');
            return modelServices.testImage(p).then(imageProbe => ({ imageProbe }), () => reject('invalid_request'));
          }
          if (p?.action === 'usage') {
            exact(p, ['action']);
            return { usage: readDesktopUsage(dbPath) };
          }
          if (p?.action === 'list') {
            exact(p, ['action']);
            return { services: modelServices.list(), models: directory() };
          }
          if (p?.action === 'setDefault') {
            exact(p, ['action', 'modelId', 'reasoningEffort']);
            try { return modelServices.setDefault(p); }
            catch (error) { reject(error.message === 'not_found' ? 'not_found' : 'invalid_request'); }
          }
          if (p?.action !== 'save') reject('invalid_request');
          exact(p, ['action', 'service', 'model']);
          try { return modelServices.save(p); }
          catch (error) { reject(['limit', 'not_found'].includes(error.message) ? error.message : 'invalid_request'); }
          break;
        }
        case 'images.stage': {
          if (!history) reject('unsupported_method');
          const opening = p && Object.hasOwn(p, 'draft');
          exact(p, ['projectId', 'sessionId', 'batchId', 'index', 'offset', 'data', 'mime', ...(opening ? ['draft'] : []), ...(Object.hasOwn(p ?? {}, 'name') ? ['name'] : [])]);
          if (opening) { draftScope(p); requireUnsaved(p.sessionId); }
          else session(p.projectId, p.sessionId);
          if (!token(p.batchId) || metadata(p.sessionId).archived) reject('invalid_request');
          return attachments.stage(p);
        }
        case 'sessions.history': {
          if (!history) reject('unsupported_method');
          exact(p, ['projectId', 'sessionId', 'before']);
          if (!token(p.projectId) || !token(p.sessionId)) reject('invalid_request');
          session(p.projectId, p.sessionId);
          if (p.before !== null && !token(p.before)) reject('invalid_cursor');
          const state = metadata(p.sessionId);
          const page = history.read(p, state.fork === true) ?? reject('invalid_cursor');
          if (migrated && state.archiveId && imported) {
            for (const message of page.messages) {
              const id = /^source-(\d+)$/.exec(message.id);
              if (!id) continue;
              const assets = imported.messageAssets(state.archiveId, Number(id[1]));
              if (assets.length) message.assets = assets;
            }
          }
          for (const message of page.messages) {
            if (!message.taskId) continue;
            const local = message.role === 'user' ? taskAssets(message.taskId) : [];
            if (local.length) message.localAssets = local;
            if (message.role === 'assistant') {
              const changes = JSON.parse(store.getSetting('desktop.changes.' + message.taskId) ?? 'null');
              if (changes?.files.length) message.workspaceChanges = {
                files: changes.files.slice(0, 12), limited: changes.limited || changes.files.length > 12,
              };
            }
            // Only advertise records that can be read without the old in-memory journal.
            if (store.getSetting('desktop.events-version.' + message.taskId) !== '1') delete message.taskId;
          }
          const last = store.latestTask(p.sessionId);
          const retryTaskId = last && ['failed', 'cancelled', 'interrupted'].includes(last.status) &&
            taskRecord(last.id)?.mode === 'ordinary' ? last.id : undefined;
          const teamGoal = desktopGoalView(store, readDesktopGoal(store, p.sessionId));
          const lastFailure = last?.status === 'failed' ? publicTaskFailure(last) : undefined;
          return { ...page, ...(teamGoal && { teamGoal }), ...(retryTaskId && { retryTaskId }),
            ...(lastFailure && { lastFailure }) };
        }
        case 'tasks.submit': {
          const opening = p && Object.hasOwn(p, 'draft');
          const explicit = p && Object.hasOwn(p, 'modelId');
          const explicitEffort = p && Object.hasOwn(p, 'reasoningEffort');
          const goalRequest = p && Object.hasOwn(p, 'teamGoal');
          const withImages = p && Object.hasOwn(p, 'imageBatch');
          const retrying = p && Object.hasOwn(p, 'retryOf');
          exact(p, ['projectId', 'sessionId', 'requestId', 'text', ...(opening ? ['draft'] : []), ...(explicit ? ['modelId'] : []),
            ...(explicitEffort ? ['reasoningEffort'] : []), ...(goalRequest ? ['teamGoal'] : []), ...(withImages ? ['imageBatch'] : []), ...(retrying ? ['retryOf'] : [])]);
          const trusted = opening ? draftScope(p) : project(p.projectId);
          if (!opening) session(p.projectId, p.sessionId);
          if (!token(p.requestId) || typeof p.text !== 'string' || !p.text.trim() || Buffer.byteLength(p.text) > 4096 || p.text.includes('\x00')) reject('invalid_request');
          if (goalRequest && (!history || !['start', 'resume'].includes(p.teamGoal))) reject('invalid_request');
          if (metadata(p.sessionId).archived) reject('not_found');
          if (withImages && (!history || !token(p.imageBatch))) reject('invalid_request');
          if (retrying && (!history || opening || explicit || explicitEffort || goalRequest || withImages ||
              !token(p.retryOf) || p.text !== '继续上次任务')) reject('invalid_request');
          const retryTarget = retrying ? task({ ...p, taskId: p.retryOf }) : undefined;
          const recovery = retryTarget && taskRecord(retryTarget.id);
          if (retrying && (recovery?.mode !== 'ordinary' ||
              !['failed', 'cancelled', 'interrupted'].includes(retryTarget.status))) reject('conflict');
          const existing = opening ? undefined : readDesktopGoal(store, p.sessionId);
          const resume = p.teamGoal === 'resume';
          if (opening && resume) reject('invalid_request');
          const modelId = recovery ? recovery.modelId : resume ? existing?.modelId : explicit ? p.modelId : directory().defaultId;
          const model = directory().options.find(m => m.id === modelId);
          if (!model) reject('invalid_request');
          if (explicitEffort && !model.reasoning?.levels.some(e => e.id === p.reasoningEffort)) reject('invalid_request');
          const reasoningEffort = recovery ? recovery.reasoningEffort : resume ? existing.reasoningEffort : explicitEffort ? p.reasoningEffort : model.reasoning?.defaultId;
          if (resume && (explicit || explicitEffort)) reject('invalid_request');
          if (recovery && reasoningEffort && !model.reasoning?.levels.some(level => level.id === reasoningEffort)) reject('invalid_request');
          const key = `${p.sessionId}:${p.requestId}`;
          const receiptKey = 'desktop.taskRequest.' + key;
          const prior = history ? JSON.parse(store.getSetting(receiptKey) ?? 'null') : requests.get(key);
          if (prior) {
            const admitted = history ? prior : journals.get(prior.id);
            if (prior.retryOf !== p.retryOf || prior.projectId !== p.projectId || prior.opening !== opening || prior.teamGoal !== p.teamGoal || store.getTask(prior.id).message !== p.text || prior.imageBatch !== p.imageBatch ||
                admitted.modelId !== modelId || admitted.reasoningEffort !== reasoningEffort) reject('conflict');
            const recordedGoal = history ? readDesktopGoal(store, p.sessionId) : admitted.goal;
            const teamGoal = recordedGoal?.taskId === prior.id ? desktopGoalView(store, recordedGoal) : undefined;
            const assets = history ? taskAssets(prior.id) : [];
            return { task: taskView(store.getTask(prior.id)), replayed: true, ...(assets.length && { assets }),
              ...(opening && { session: sessionView(session(p.projectId, p.sessionId), trusted) }), ...(teamGoal && { teamGoal }) };
          }
          if (retryTarget && store.latestTask(p.sessionId)?.id !== retryTarget.id) reject('conflict');
          let draftTitle;
          if (opening) {
            requireUnsaved(p.sessionId);
            const active = sessionList(p.projectId, trusted).length;
            if (active >= 16) reject('limit');
            draftTitle = `新会话 ${active + 1}`;
          }
          const status = desktopGoalView(store, existing)?.status;
          if (existing?.requestId === p.requestId || status === 'queued' || status === 'running') reject('conflict');
          if (resume && (!['paused', 'blocked', 'waiting'].includes(status) || existing.objective !== p.text)) reject('conflict');
          if (p.teamGoal === 'start' && existing && status !== 'completed') reject('conflict');
          const goal = goalRequest ? {
            ...(resume ? existing : { id: randomUUID(), objective: p.text, initialObjective: p.text, revision: 0, round: 0 }),
            elapsedBaseMs: resume ? desktopGoalView(store, existing).timing.elapsedMs : 0,
            timingPartial: resume ? desktopGoalView(store, existing).timing.partial === true : false,
            modelId, reasoningEffort, requestId: p.requestId, phase: 'planning', verifiedMembers: 0, toolPreviewLimited: false,
          } : undefined;
          if ((history ? store.countActiveTasks() : requests.size) >= 32) reject('limit');
          if (history && journals.size >= 96) {
            for (const [id, journal] of journals) {
              if (journal.ended) journals.delete(id);
              if (journals.size < 64) break;
            }
          }
          const incoming = withImages ? attachments.peek(p.projectId, p.sessionId, p.imageBatch) : [];
          if (!model.imageInput && (incoming.some(item => item.type === 'image') || recovery?.assets?.some(item => item.type === 'image'))) reject('invalid_request');
          const assets = recovery?.assets ?? (incoming.length ? assetStore.save(incoming) : []);
          const originalId = recovery ? recovery.originalId ?? retryTarget.id : undefined;
          const originalText = originalId ? store.getTask(originalId).message : undefined;
          const configured = modelServices && modelServices.route(modelId);
          if (migrated && !configured) reject('invalid_request');
          if (migrated || canAdopt) requireWorkspace(trusted.path);
          const created = scheduler.submit({ conversationId: p.sessionId, message: p.text, persistentGoal: !!goal,
            ...(draftTitle && { prepare: () => store.createConversation(p.projectId, draftTitle, p.sessionId) }),
            onCreate: t => {
              if (goal) {
                saveDesktopGoal(store, p.sessionId, Object.assign(goal, { taskId: t.id }));
                // Goal state is saved above; public projection is also retained for ordinary desktop tasks.
              }
              if (goal || history) store.setSetting('desktop.events-version.' + t.id, '1');
              if (history) store.setSetting(receiptKey, JSON.stringify({
                id: t.id, projectId: p.projectId, opening, teamGoal: p.teamGoal, imageBatch: p.imageBatch, modelId, reasoningEffort, retryOf: p.retryOf,
              }));
              if (history) store.setSetting('desktop.task.' + t.id, JSON.stringify({
                mode: goal ? 'goal' : 'ordinary', modelId, reasoningEffort, assets, originalId,
              }));
              journals.set(t.id, { modelId, reasoningEffort, goal, assets, originalText, configured, policy: executionSettings(), events: [], last: 0, floor: 0, bytes: 0, statistics: desktopTaskStatistics() });
            } });
          if (withImages) attachments.consume(p.projectId, p.sessionId, p.imageBatch);
          if (!history) requests.set(key, { id: created.id, projectId: p.projectId, opening, teamGoal: p.teamGoal, imageBatch: p.imageBatch });
          return { task: taskView(created), replayed: false,
            ...(assets.length && { assets: taskAssets(created.id) }),
            ...(opening && { session: sessionView(session(p.projectId, p.sessionId), trusted) }),
            ...(goal && { teamGoal: desktopGoalView(store, goal) }) };
        }
        case 'tasks.cancel': exact(p, ['projectId', 'sessionId', 'taskId']); task(p);
          return { task: taskView(scheduler.cancel(p.taskId)) };
        case 'tasks.events': {
          exact(p, ['projectId', 'sessionId', 'taskId', 'cursor', 'limit']); const found = task(p);
          if (!Number.isSafeInteger(p.limit) || p.limit < 1 || p.limit > 100) reject('invalid_request');
          let after = 0;
          if (p.cursor !== null) {
            if (typeof p.cursor !== 'string' || p.cursor.length > 64 || !p.cursor.startsWith(`${found.id}:`)) reject('invalid_cursor');
            const value = p.cursor.slice(found.id.length + 1);
            if (!/^(0|[1-9][0-9]{0,15})$/.test(value)) reject('invalid_cursor'); after = Number(value);
            if (!Number.isSafeInteger(after)) reject('invalid_cursor');
          }
          const journal = journals.get(found.id);
          if (store.getSetting('desktop.events-version.' + found.id) === '1') {
            let page;
            try { page = store.publicEventPage(found.id, after, p.limit); } catch { reject('invalid_cursor'); }
            const recorded = readDesktopGoal(store, p.sessionId);
            const teamGoal = recorded?.taskId === found.id ? desktopGoalView(store, recorded) : undefined;
            const ended = terminal.has(found.status);
            return { task: taskView(found), terminal: ended, events: page.events,
              cursor: `${found.id}:${page.next}`, hasMore: page.hasMore, eventProtocol: 'durable-v1',
              ...(teamGoal && { teamGoal }),
              ...(ended && !page.hasMore && journal ? { statistics: journal.statistics.snapshot(),
                ...(journal.changes && { workspaceChanges: journal.changes }) } : {}) };
          }
          if (!journal) reject(history ? 'cursor_expired' : 'not_found');
          if (after < journal.floor) reject('cursor_expired');
          if (after > journal.last) reject('invalid_cursor');
          const events = []; let bytes = 0;
          for (const { item, bytes: size } of journal.events) {
            if (item.sequence <= after) continue;
            if (events.length >= p.limit || bytes + size > 64 * 1024) break;
            events.push(item); bytes += size;
          }
          const next = events.at(-1)?.sequence ?? after;
          const hasMore = next < journal.last, ended = terminal.has(found.status);
          const teamGoal = desktopGoalView(store, journal.goal);
          return { task: taskView(found), terminal: ended, events,
            cursor: `${found.id}:${next}`, hasMore,
            ...(teamGoal && { teamGoal }),
            ...(ended && !hasMore ? { statistics: journal.statistics.snapshot(),
              ...(journal.changes && { workspaceChanges: journal.changes }) } : {}) };
        }
        default: reject('unsupported_method');
      }
    }
    // Synchronous admission: no await between idempotency lookup and task creation.
    function call(input) {
      const failed = error => ({ version: 1, id: token(input?.id) ? input.id : null, ok: false,
        error: { code: error instanceof Rejected ? error.code : 'internal' } });
      try {
        exact(input, ['version', 'id', 'method', 'params']);
        if (input.version !== 1 || !token(input.id) || typeof input.method !== 'string') reject('invalid_request');
        if (closed) reject('closed');
        const result = dispatch(input.method, input.params);
        const success = value => ({ version: 1, id: input.id, ok: true, result: value });
        return result instanceof Promise ? result.then(success, failed) : success(result);
      } catch (error) { return failed(error); }
    }
    async function close() {
      closed = true;
      attachments.clear();
      if (!closing) closing = (async () => {
        await adoption?.catch(() => {});
        const drained = await scheduler.shutdown({ timeoutMs: 15000 });
        if (!drained.drained) throw new Error('Desktop drain incomplete; state retained');
        await extensions.close(); await fixture?.close(); imported?.close(); history?.close(); store.close(); await release();
      })();
      return closing;
    }
    await lease?.ready();
    return { call, close, trustedProjects };
  } catch (error) {
    const drained = await scheduler?.shutdown({ timeoutMs: 15000 });
    if (!drained || drained.drained) { await fixture?.close(); imported?.close(); history?.close(); store?.close(); await release(); }
    throw error;
  }
}
