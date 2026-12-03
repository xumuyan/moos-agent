import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { Store } from '../../services/agent/store.mjs';
import { startDesktopHost } from './desktop-host.mjs';

function wire(host) {
  let n = 0;
  const call = (method, params = {}) => host.call({ version: 1, id: `call-${++n}`, method, params });
  const ok = (method, params) => {
    const response = call(method, params);
    assert.equal(response.ok, true, JSON.stringify(response));
    return response.result;
  };
  assert.equal(ok('projects.list').teamGoals, true);
  const scopes = ok('projects.list').projects.map(({ id: projectId }) => ({
    projectId, sessionId: ok('sessions.list', { projectId }).sessions[0].id,
  }));
  return { call, ok, scopes };
}

async function isolated(t) {
  const profileDir = await realpath(await mkdtemp(join(tmpdir(), 'muma-team-goal-test-')));
  let host;
  t.after(async () => { await host?.close(); await rm(profileDir, { recursive: true, force: true }); });
  return {
    profileDir,
    get host() { return host; },
    async open() { if (host) await host.close(); host = await startDesktopHost({ profileDir }); return wire(host); },
  };
}

async function observe(ok, scope, taskId, until = page => page.terminal && !page.hasMore) {
  const deadline = Date.now() + 15000;
  let cursor = null;
  const events = [];
  do {
    const page = ok('tasks.events', { ...scope, taskId, cursor, limit: 100 });
    cursor = page.cursor;
    events.push(...page.events);
    if (until(page, events)) return { ...page, events };
    if (!page.hasMore) await delay(20);
  } while (Date.now() < deadline);
  throw Error('Team goal did not reach expected status');
}

test('team goal continues on verified gap, completes only after independent evidence and ignores cumulative token budget', { timeout: 30000 }, async t => {
  const box = await isolated(t);
  const { call, ok, scopes: [a, b] } = await box.open();
  const command = { ...a, text: 'N01_GOAL_REPAIR', requestId: 'repair', teamGoal: 'start' };
  const start = ok('tasks.submit', command);
  assert.equal(start.teamGoal.status, 'queued');
  assert.deepEqual(start.teamGoal.timing, { elapsedMs: 0 });
  assert.equal(ok('tasks.submit', command).task.id, start.task.id);
  assert.equal(call('tasks.submit', { ...command, requestId: 'other-goal' }).error.code, 'conflict');
  assert.equal(call('tasks.submit', { ...command, teamGoal: 'bogus' }).error.code, 'invalid_request');
  assert.equal(call('tasks.events', { ...b, taskId: start.task.id, cursor: null, limit: 10 }).error.code, 'not_found');
  const page = await observe(ok, a, start.task.id);
  assert.equal(page.teamGoal.id, start.teamGoal.id);
  assert.equal(page.teamGoal.round, 2);
  assert.equal(page.teamGoal.status, 'completed');
  assert.equal(page.teamGoal.verifiedMembers, 1);
  assert.match(page.events.filter(e => e.type === 'text_delta').map(e => e.payload.delta).join(''), /目标已独立验证/);
  assert.equal(await readFile(join(box.profileDir, 'workspace-0/team-goal-result.txt'), 'utf8'), 'goal-complete\n');
  await box.host.close();
  const stored = new Store({ dbPath: join(box.profileDir, 'data/desktop.sqlite') });
  try {
    assert.ok(stored.listEvents(start.task.id).some(e => e.type === 'usage' && e.payload.inputTokens > 2000000));
  } finally { stored.close(); }
});

test('team goal pause drains the owned tool, preserves another project, and resumes after reopening without replay', { timeout: 45000 }, async t => {
  const box = await isolated(t);
  const { ok, scopes: [a, b] } = await box.open();
  const params = { ...a, text: 'N01_GOAL_PAUSE', requestId: 'pause', teamGoal: 'start' };
  const first = ok('tasks.submit', params);
  await observe(ok, a, first.task.id, (_page, events) => events.some(e => e.type === 'tool_start' && e.payload.toolName === 'bash'));
  let child;
  const deadline = Date.now() + 5000;
  while (!child && Date.now() < deadline) {
    try { child = Number(await readFile(join(box.profileDir, 'workspace-0/fixture-goal-hold.pid'), 'utf8')); }
    catch (e) { if (e.code !== 'ENOENT') throw e; await delay(20); }
  }
  assert.ok(Number.isSafeInteger(child) && child > 1);
  const parallel = ok('tasks.submit', { ...b, text: 'N01_GOAL_OTHER', requestId: 'parallel', teamGoal: 'start' });
  ok('tasks.cancel', { ...a, taskId: first.task.id });
  const stopped = await observe(ok, a, first.task.id);
  assert.equal(stopped.teamGoal.status, 'paused');
  assert.ok(stopped.teamGoal.timing.elapsedMs > 0);
  assert.equal(stopped.teamGoal.timing.runningSince, undefined);
  assert.throws(() => process.kill(child, 0), { code: 'ESRCH' });
  assert.equal((await observe(ok, b, parallel.task.id)).teamGoal.status, 'completed');
  const reopened = await box.open();
  assert.equal(reopened.ok('sessions.history', { ...a, before: null }).teamGoal.status, 'paused');
  assert.deepEqual(reopened.ok('sessions.history', { ...a, before: null }).teamGoal.timing, stopped.teamGoal.timing);
  const replay = reopened.ok('tasks.submit', params);
  assert.equal(replay.replayed, true);
  assert.equal(replay.task.id, first.task.id);
  const next = reopened.ok('tasks.submit', { ...params, requestId: 'resume', teamGoal: 'resume' });
  assert.equal(next.teamGoal.id, first.teamGoal.id);
  assert.equal(next.teamGoal.timing.elapsedMs, stopped.teamGoal.timing.elapsedMs);
  assert.notEqual(next.task.id, first.task.id);
  const result = await observe(reopened.ok, a, next.task.id);
  assert.equal(result.teamGoal.status, 'completed');
  assert.equal(result.teamGoal.round, 2);
  assert.ok(result.teamGoal.members.length >= 2);
  assert.ok(result.teamGoal.members.some(member => member.role === 'verifier' && member.outcome?.code === 'verified'));
  assert.ok(result.teamGoal.members.some(member => member.requests > 0));
  const stored = reopened.ok('sessions.history', { ...a, before: null }).teamGoal;
  assert.deepEqual(stored.members, result.teamGoal.members);
});

test('the same independent rejection continues working until the full objective is verified', { timeout: 45000 }, async t => {
  const box = await isolated(t);
  const { ok, scopes: [a] } = await box.open();
  const start = ok('tasks.submit', { ...a, text: 'N01_GOAL_BLOCK', requestId: 'repeated-gap', teamGoal: 'start' });
  const result = await observe(ok, a, start.task.id);
  assert.equal(result.teamGoal.status, 'completed');
  assert.equal(result.teamGoal.round, 4);
  assert.equal(result.teamGoal.errorCode, null);
  assert.ok(result.events.some(e => e.type === 'text_delta'));
});

test('only a stopped scoped goal can be cleared; history and files survive deletion and restart', { timeout: 45000 }, async t => {
  const box = await isolated(t);
  const { ok, call, scopes: [a, b] } = await box.open();
  await writeFile(join(box.profileDir, 'workspace-0/keep.txt'), 'existing-project-file\n');
  const start = ok('tasks.submit', { ...a, text: 'N01_GOAL_PAUSE', requestId: 'delete-goal', teamGoal: 'start' });
  await observe(ok, a, start.task.id, (_page, events) => events.some(e => e.type === 'tool_start'));
  assert.equal(call('sessions.manage', { ...a, action: 'clearGoal' }).error.code, 'conflict');
  assert.equal(call('sessions.manage', { projectId: b.projectId, sessionId: a.sessionId, action: 'clearGoal' }).error.code, 'not_found');
  ok('tasks.cancel', { ...a, taskId: start.task.id });
  await observe(ok, a, start.task.id);
  await delay(20);
  const before = ok('sessions.history', { ...a, before: null });
  assert.equal(before.teamGoal.status, 'paused');
  const storedBefore = new Store({ dbPath: join(box.profileDir, 'data/desktop.sqlite') });
  const beforeRows = storedBefore.listMessages(a.sessionId); storedBefore.close();
  const beforeFile = await readFile(join(box.profileDir, 'workspace-0/keep.txt'), 'utf8');
  ok('sessions.manage', { ...a, action: 'clearGoal' });
  assert.equal(ok('sessions.history', { ...a, before: null }).teamGoal, undefined);
  const reopened = await box.open();
  const after = reopened.ok('sessions.history', { ...a, before: null });
  assert.equal(after.teamGoal, undefined);
  const storedAfter = new Store({ dbPath: join(box.profileDir, 'data/desktop.sqlite') });
  try { assert.deepEqual(storedAfter.listMessages(a.sessionId), beforeRows); } finally { storedAfter.close(); }
  assert.equal(await readFile(join(box.profileDir, 'workspace-0/keep.txt'), 'utf8'), beforeFile);
  assert.equal(reopened.call('tasks.submit', { ...a, text: 'N01_GOAL_PAUSE', requestId: 'resume-deleted', teamGoal: 'resume' }).error.code, 'invalid_request');
});

test('editing a stopped goal checks its version and scope, preserves history and resumes only the latest objective', { timeout: 45000 }, async t => {
  const box = await isolated(t);
  const { ok, call, scopes: [a, b] } = await box.open();
  const first = ok('tasks.submit', { ...a, text: 'N01_GOAL_PAUSE', requestId: 'edit-in-flight', teamGoal: 'start' });
  await observe(ok, a, first.task.id, (_p, events) => events.some(e => e.type === 'tool_start'));
  const edit = { ...a, action: 'updateGoal', goalId: first.teamGoal.id, revision: 0, text: 'N01_GOAL_PAUSE 新增完整目标要求' };
  assert.equal(call('sessions.manage', { ...edit, projectId: b.projectId }).error.code, 'not_found');
  const changed = ok('sessions.manage', edit);
  assert.equal(changed.teamGoal.revision, 1); assert.equal(changed.teamGoal.objective, edit.text);
  assert.equal(call('sessions.manage', edit).error.code, 'conflict');
  ok('tasks.cancel', { ...a, taskId: first.task.id });
  await observe(ok, a, first.task.id);
  const reopened = await box.open();
  const saved = reopened.ok('sessions.history', { ...a, before: null });
  assert.equal(saved.teamGoal.objective, edit.text); assert.equal(saved.teamGoal.revision, 1);
  assert.ok(saved.messages.some(m => m.text === '更新目标：\n' + edit.text));
  assert.equal(reopened.call('tasks.submit', { ...a, requestId: 'stale-resume', teamGoal: 'resume', text: 'N01_GOAL_PAUSE' }).error.code, 'conflict');
  const next = reopened.ok('tasks.submit', { ...a, requestId: 'latest-resume', teamGoal: 'resume', text: edit.text });
  assert.equal((await observe(reopened.ok, a, next.task.id)).teamGoal.status, 'completed');
});
