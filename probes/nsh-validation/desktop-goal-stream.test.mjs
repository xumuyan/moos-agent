import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { startDesktopHost } from './desktop-host.mjs';

test('goal wire retains every tool and output past old limits and reopens without a live journal', { timeout: 120000 }, async t => {
  const profileDir = await realpath(await mkdtemp(join(tmpdir(), 'muma-goal-stream-')));
  let host = await startDesktopHost({ profileDir, runGoal: async (options, _goal, update) => {
    for (let n = 0; n < 1500; n++) {
      options.signal.throwIfAborted();
      options.emit('tool_start', { toolName: 'bash', toolCallId: `cmd-${n}`, args: { command: `printf 'step-${n}'` }, phase: 'working', round: 1 });
      options.emit('tool_end', { toolName: 'bash', toolCallId: `cmd-${n}`, isError: false,
        result: { content: [{ type: 'text', text: `real output ${n}` }] }, phase: 'working', round: 1 });
    }
    options.emit('text_delta', { delta: '完整结果😀'.repeat(3000), phase: 'verified', round: 1 });
    update({ phase: 'verified', round: 1, verifiedMembers: 1 });
    return { text: '完整结果' };
  } });
  t.after(async () => { await host.close(); await rm(profileDir, { recursive: true, force: true }); });
  let id = 0;
  const ok = (method, params = {}) => {
    const response = host.call({ version: 1, id: `call-${++id}`, method, params });
    assert.equal(response.ok, true, JSON.stringify(response)); return response.result;
  };
  const projects = ok('projects.list').projects;
  const scope = { projectId: projects[0].id, sessionId: ok('sessions.list', { projectId: projects[0].id }).sessions[0].id };
  const start = ok('tasks.submit', { ...scope, text: '长过程验收', requestId: 'stream', teamGoal: 'start' });
  let page;
  const deadline = Date.now() + 110000;
  do { await delay(20); page = ok('tasks.events', { ...scope, taskId: start.task.id, cursor: null, limit: 100 }); }
  while (!page.terminal && Date.now() < deadline);
  assert.equal(page.terminal, true);
  await host.close(); host = await startDesktopHost({ profileDir });
  const received = []; let cursor = null;
  do {
    page = ok('tasks.events', { ...scope, taskId: start.task.id, cursor, limit: 100 });
    assert.equal(page.eventProtocol, 'durable-v1');
    received.push(...page.events); cursor = page.cursor;
  } while (page.hasMore);
  assert.equal(received.filter(e => e.type === 'tool_start').length, 1500);
  assert.equal(received.filter(e => e.type === 'tool_end').length, 1500);
  assert.match(received.find(e => e.type === 'tool_end').payload.outputPreview, /real output/);
  assert.equal(received.filter(e => e.type === 'text_delta').map(e => e.payload.delta).join(''), '完整结果😀'.repeat(3000) + '完整结果');
  assert.equal(page.task.status, 'succeeded');
  assert.equal(page.teamGoal.toolPreviewLimited, false);
  assert.ok(received.at(-1).sequence > 4096);
});
