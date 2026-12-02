import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { DesktopController } from './desktop-session-controller.ts';

function fixture(t, events) {
  let polls = 0, submits = 0;
  const scope = { projectId: 'project', sessionId: 'chat' };
  const task = { id: 'task', ...scope, status: 'running', errorCode: null };
  const controller = new DesktopController(async (method, params) => {
    if (method === 'projects.list') return { projects: [{ id: 'project', name: 'project' }] };
    if (method === 'sessions.list') return { sessions: [{ id: 'chat', projectId: 'project', title: 'chat' }] };
    if (method === 'tasks.submit') { submits++; return { task, replayed: false }; }
    if (method === 'tasks.cancel') return { task };
    return events(params, ++polls, task);
  }, () => {}, 0);
  t.after(() => controller.dispose());
  return { controller, count: () => ({ polls, submits }) };
}
async function until(check) {
  const deadline = Date.now() + 15000;
  while (!check() && Date.now() < deadline) await delay(5);
  assert.ok(check(), 'controller did not reach expected state');
}

test('polling continues across empty nonterminal pages past both old observation budgets without resubmission', async t => {
  const { controller, count } = fixture(t, (_params, n, task) => ({ task: { ...task, status: n === 2505 ? 'succeeded' : 'running' },
    events: [], hasMore: false, terminal: n === 2505, cursor: 'task:0', eventProtocol: 'durable-v1' }));
  await controller.start(); await controller.submit('goal');
  controller.current.polls = 36000;
  await until(() => controller.current.drained || !!controller.current.error);
  assert.equal(controller.current.error, ''); assert.equal(controller.current.task.status, 'succeeded');
  assert.equal(count().polls, 2505); assert.equal(count().submits, 1);
  assert.ok(controller.current.polls > 36000);
});

test('sparse durable sequences exceed 4096 and bounded viewport retains a cursor for all persisted events', async t => {
  const { controller } = fixture(t, (params, _n, task) => {
    const after = params.cursor ? Number(params.cursor.split(':')[1]) : 0;
    const start = after / 2;
    const events = Array.from({ length: Math.min(100, 4500 - start) }, (_, i) => ({ sequence: (start + i + 1) * 2,
      type: 'tool_end', payload: { toolCallId: `step-${start + i}`, toolName: 'bash', isError: false, outputPreview: 'output'.repeat(600) } }));
    const next = events.at(-1)?.sequence ?? after, ended = next === 9000;
    return { task: { ...task, status: ended ? 'succeeded' : 'running' }, events, hasMore: !ended, terminal: ended,
      cursor: `task:${next}`, eventProtocol: 'durable-v1' };
  });
  await controller.start(); await controller.submit('goal');
  await until(() => controller.current.drained || !!controller.current.error);
  assert.equal(controller.current.error, ''); assert.equal(controller.current.cursor, 'task:9000');
  assert.ok(controller.current.rows.length <= 1024); assert.ok(controller.current.droppedRows > 0);
  assert.equal(controller.current.rows[0].body, 'goal');
  assert.equal(controller.current.rows.at(-1).outputPreview.length, 3600);
  assert.ok(controller.current.rows.reduce((n, r) => n + r.body.length + (r.outputPreview?.length ?? 0) + (r.commandPreview?.length ?? 0), 0) <= 1024 * 1024);
});

test('a malformed or foreign event page never advances the cursor or partially mutates rows', async t => {
  const { controller } = fixture(t, (_params, _n, task) => ({ task, hasMore: false, terminal: false, cursor: 'task:2',
    events: [{ sequence: 1, type: 'text_delta', payload: { delta: 'must not commit', truncated: false } },
      { sequence: 2, type: 'tool_end', payload: { toolCallId: 'x', toolName: 'bash', isError: 'invalid' } }] }));
  await controller.start(); await controller.submit('goal');
  await until(() => !!controller.current.error);
  assert.equal(controller.current.cursor, null); assert.equal(controller.current.rows.length, 1);
});

test('a foreign task page cannot enter the selected conversation', async t => {
  const { controller, count } = fixture(t, (_params, _n, task) => ({ task: { ...task, sessionId: 'foreign' },
    events: [], terminal: false, hasMore: false, cursor: 'task:0', eventProtocol: 'durable-v1' }));
  await controller.start(); await controller.submit('goal');
  await until(() => !!controller.current.error);
  assert.equal(controller.current.error, 'invalid_response'); assert.equal(controller.current.cursor, null);
  assert.equal(count().submits, 1);
});

test('reattaching a running goal is read-only and stop still works after an observation error', async t => {
  const scope = { projectId: 'project', sessionId: 'chat' };
  let reads = 0, submits = 0, cancels = 0, cancelled = false;
  const task = { id: 'existing-task', ...scope, status: 'running', errorCode: null };
  const controller = new DesktopController(async (method) => {
    if (method === 'projects.list') return { projects: [{ id: 'project', name: 'project' }] };
    if (method === 'sessions.list') return { sessions: [{ id: 'chat', projectId: 'project', title: 'chat' }] };
    if (method === 'tasks.submit') { submits++; throw Error('must not submit'); }
    if (method === 'tasks.cancel') { cancels++; cancelled = true; return { task: { ...task, status: 'running' } }; }
    if (++reads === 1) throw Error('closed');
    return { task: { ...task, status: cancelled ? 'cancelled' : 'running' }, events: [], hasMore: false,
      terminal: cancelled, cursor: 'existing-task:0', eventProtocol: 'durable-v1' };
  }, () => {}, 0);
  t.after(() => controller.dispose());
  await controller.start();
  assert.equal(controller.attach(task, '原目标'), true);
  await until(() => !!controller.current.error);
  assert.equal(controller.current.busy, false);
  await controller.stop();
  await until(() => controller.current.drained || !!controller.current.error);
  assert.equal(controller.current.error, ''); assert.equal(controller.current.task.status, 'cancelled');
  assert.equal(submits, 0); assert.equal(cancels, 1);
});

test('background queue submits only into an already registered exact scope without changing selection', async t => {
 const sent = [];
 const controller = new DesktopController(async (method, p) => {
  if (method === 'projects.list') return { projects: [{ id: 'project', name: 'project' }] };
  if (method === 'sessions.list') return { sessions: ['one','two'].map(id => ({ id, projectId: 'project', title: id })) };
  if (method === 'tasks.submit') { sent.push(p); return { task: { ...p, id: 'bg', status: 'running', errorCode: null }, replayed: false }; }
  return { task: { ...p, id: 'bg', status: 'running', errorCode: null }, events: [], cursor: 'bg:0', hasMore: false, terminal: false };
 }, () => {}, 250);
 t.after(() => controller.dispose()); await controller.start(); controller.selectSession('two');
 assert.equal(await controller.submit('wrong project', { projectId: 'other', sessionId: 'one' }), false);
 assert.equal(await controller.submit('unknown chat', { projectId: 'project', sessionId: 'absent' }), false);
 assert.equal(sent.length, 0);
 assert.equal(await controller.submit('queued in original', { projectId: 'project', sessionId: 'one' }), true);
 assert.equal(controller.sessionId, 'two'); assert.equal(controller.current.busy, false);
 assert.equal(controller.conversations.get('one').busy, true);
 assert.deepEqual(sent.map(({ projectId, sessionId, text }) => ({ projectId, sessionId, text })), [{ projectId: 'project', sessionId: 'one', text: 'queued in original' }]);
 assert.equal(await controller.submit('duplicate while active', { projectId: 'project', sessionId: 'one' }), false);
 controller.dispose(); assert.equal(await controller.submit('closed', { projectId: 'project', sessionId: 'one' }), false);
});
