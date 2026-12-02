import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PassThrough } from 'node:stream';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import { TaskFailure } from '../../services/agent/errors.mjs';
import { DEFAULT_TASK_TIMEOUT_MS } from '../../services/agent/task-policy.mjs';
import { serveDesktopPipe } from './desktop-host-stdio.mjs';
import { MOCK_PNG } from '../../packages/pi-runtime/mock-images-server.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { startDesktopHost } from './desktop-host.mjs';

const call = (host, method, params = {}) => host.call({ version: 1, id: 'check', method, params });
function result(host, method, params) {
  const response = call(host, method, params);
  assert.ok(response.ok, JSON.stringify(response.error));
  return response.result;
}
const code = (host, method, params) => call(host, method, params).error?.code;
const model = { id: null, label: 'Fixture Relay Model', model: 'relay-sol', imageInput: true,
  contextWindow: 256000, maxTokens: 16384, efforts: ['off', 'low', 'high'], defaultEffort: 'high' };
const service = { id: null, name: 'Relay A', baseUrl: 'https://relay.example.invalid/v1',
  service: 'openai', api: 'openai-responses', apiKey: 'local-synthetic-fixture-only' };

async function profile(t, options) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'n01-management-')));
  let active;
  t.after(async () => {
    await active?.close();
    await rm(root, { recursive: true, force: true });
  });
  return { root, launch: async () => (active = await startDesktopHost({ ...options, profileDir: root })) };
}
function scopeFor(host, projectIndex = 0) {
  const projectId = result(host, 'projects.list').projects[projectIndex].id;
  const sessionId = result(host, 'sessions.list', { projectId }).sessions[0].id;
  return { projectId, sessionId };
}
async function drain(host, scope, taskId) {
  const end = Date.now() + 24000;
  const events = [];
  let cursor = null;
  while (Date.now() < end) {
    const page = result(host, 'tasks.events', { ...scope, taskId, cursor, limit: 100 });
    events.push(...page.events);
    if (page.terminal && !page.hasMore) return { ...page, events };
    cursor = page.cursor;
    await delay(25);
  }
  assert.fail('task did not drain');
}

test('NSH model sites persist independently and never return keys; the selected effort routes into PI', async t => {
  const observations = [];
  const { root, launch } = await profile(t, { run: async input => {
    observations.push({ model: input.provider.model, level: input.provider.thinkingLevel, key: input.apiKey });
    return { text: 'isolated route checked' };
  } });
  let host = await launch();
  assert.equal(result(host, 'projects.list').desktopManagement, true);
  const save = (service, model) => result(host, 'models.manage', { action: 'save', service, model });
  assert.equal(code(host, 'models.manage', { action: 'save', service: { ...service, baseUrl: 'http://relay.example.invalid' }, model }), 'invalid_request');
  const created = save(service, model);
  const group = created.services[0];
  assert.equal(group.hasKey, true);
  assert.ok(!JSON.stringify(created).includes(service.apiKey));
  const firstModel = group.models[0];
  save({ ...group, apiKey: '' }, { ...model, model: 'relay-astra', label: 'Astra', efforts: ['off'] , defaultEffort: 'off' });
  const edited = save({ ...group, name: 'Relay A renamed', apiKey: '' }, { ...firstModel, label: 'Sol edited' });
  save({ ...service, name: 'Relay B' }, { ...model, label: 'Same model at B' });
  assert.notEqual(edited.models.options.at(-1)?.id, firstModel.id);
  assert.equal(edited.services[0].models.length, 2);
  const privateFile = await lstat(join(root, 'private', 'credentials.json'));
  assert.equal(privateFile.mode & 0o777, 0o600);
  assert.equal((await lstat(join(root, 'private'))).mode & 0o777, 0o700);
  await host.close();
  host = await launch();
  const after = result(host, 'models.manage', { action: 'list' });
  assert.deepEqual(after.services.map(group => [group.name, group.models.length]), [['Relay A renamed', 2], ['Relay B', 1]]);
  assert.equal(after.models.options.find(m => m.id === firstModel.id).label, 'Sol edited');
  assert.ok(!JSON.stringify(after).includes(service.apiKey));
  const scope = scopeFor(host);
  const { task } = result(host, 'tasks.submit', { ...scope, text: 'verify configured route', requestId: 'route',
    modelId: firstModel.id, reasoningEffort: 'low' });
  assert.equal((await drain(host, scope, task.id)).task.status, 'succeeded');
  assert.deepEqual(observations, [{ model: model.model, level: 'low', key: service.apiKey }]);
});

test('NSH image generation settings work through the pipe, persist and mount only when enabled in real PI', { timeout: 30000 }, async t => {
  const { launch } = await profile(t);
  const baseUrl = 'https://images.example.invalid/v1';
  const apiKey = 'synthetic-image-settings-only';
  const network = [];
  const originalFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    if (typeof input !== 'string' || !input.startsWith(baseUrl + '/')) return originalFetch(input, options);
    const path = input.slice(baseUrl.length);
    network.push({ path, method: options.method ?? 'GET', authorization: options.headers.authorization,
      ...(options.body && { body: JSON.parse(options.body) }) });
    if (path === '/models') return Response.json({ data: [] });
    if (path === '/images/generations') return Response.json({ data: [{ b64_json: MOCK_PNG.toString('base64') }] });
    throw Error('unexpected synthetic endpoint');
  });
  let host = await launch();
  const status = () => result(host, 'models.manage', { action: 'image-status' }).imageSettings;
  const request = { action: 'image-save', enabled: true, baseUrl, model: 'image-local-test', apiKey };
  const save = changes => result(host, 'models.manage', { ...request, ...changes }).imageSettings;
  assert.deepEqual(status(), { enabled: false, baseUrl: '', model: 'gpt-image-2.5-flare', keyConfigured: false });
  assert.equal(code(host, 'models.manage', { ...request, apiKey: '' }), 'invalid_request');
  assert.equal(code(host, 'models.manage', { ...request, baseUrl: 'https://x.invalid/v1?secret=abc' }), 'invalid_request');
  assert.deepEqual(save({}), { enabled: true, baseUrl, model: request.model, keyConfigured: true });
  assert.equal(code(host, 'models.manage', { ...request, baseUrl: 'https://elsewhere.invalid/v1', apiKey: '' }), 'invalid_request');
  assert.equal(save({ baseUrl: baseUrl + '/', apiKey: '' }).baseUrl, baseUrl);
  const priorModel = result(host, 'models.manage', { action: 'save', service, model }).services[0].models[0];
  await host.close();
  host = await launch();
  assert.equal(status().enabled, true);
  assert.equal(result(host, 'models.manage', { action: 'list' }).services[0].models[0].id, priorModel.id);
  const pipeInput = new PassThrough(), pipeOutput = new PassThrough();
  const pipe = serveDesktopPipe({ input: pipeInput, output: pipeOutput, start: async () => ({ call: host.call, close() {} }) });
  t.after(async () => { pipeInput.destroy(); await pipe; });
  const data = once(pipeOutput, 'data');
  pipeInput.write(JSON.stringify({ version: 1, id: 'image-connect', method: 'models.manage',
    params: { action: 'image-test', baseUrl, apiKey: '' } }) + '\n');
  const [frame] = await data;
  assert.deepEqual(JSON.parse(frame).result, { imageProbe: { ok: true, status: 200 } });
  assert.deepEqual(network, [{ path: '/models', method: 'GET', authorization: 'Bearer ' + apiKey }]);
  const scope = scopeFor(host);
  const workspace = result(host, 'sessions.list', { projectId: scope.projectId }).sessions[0].preview.workspacePath;
  async function generate(requestId) {
    const { task } = result(host, 'tasks.submit', { ...scope, text: 'N01_GENERATE_IMAGE', requestId });
    const done = await drain(host, scope, task.id);
    assert.equal(done.task.status, 'succeeded');
    const output = done.events.filter(event => event.type === 'text_delta').map(event => event.payload.delta).join('');
    return { done, output };
  }
  const { done, output } = await generate('image-enabled');
  assert.match(output, /图片已生成并保存到 images\//);
  assert.ok(done.events.some(event => event.type === 'tool_end' && event.payload.toolName === 'generate_image' && !event.payload.isError));
  assert.doesNotMatch(JSON.stringify(done), /synthetic-image-settings-only/);
  const expected = { prompt: '合成验收图', model: 'image-local-test', n: 1 };
  const generation = network[1];
  assert.equal(generation.path, '/images/generations');
  assert.equal(generation.method, 'POST');
  assert.equal(generation.authorization, 'Bearer ' + apiKey);
  for (const [key, value] of Object.entries(expected)) assert.equal(generation.body[key], value);
  const [name] = await readdir(join(workspace, 'images'));
  assert.deepEqual(await readFile(join(workspace, 'images', name)), MOCK_PNG);
  assert.equal(save({ enabled: false, apiKey: '' }).enabled, false);
  assert.equal((await generate('image-disabled')).output, 'N01_IMAGE_TOOL_DISABLED');
  assert.equal(network.length, 2);
});

test('NSH sessions preserve history and ownership across archive, restart and restore', async t => {
  const { launch } = await profile(t, { run: async () => ({ text: 'saved reply' }) });
  let host = await launch();
  const scope = scopeFor(host);
  const other = scopeFor(host, 1);
  const { task } = result(host, 'tasks.submit', { ...scope, requestId: 'first', text: 'saved prompt' });
  assert.equal((await drain(host, scope, task.id)).task.status, 'succeeded');
  const manage = (action, fields = {}) => result(host, 'sessions.manage', { ...scope, action, ...fields });
  assert.equal(code(host, 'sessions.manage', { ...scope, projectId: other.projectId, action: 'rename', title: 'outside allowed scope' }), 'not_found');
  assert.equal(manage('rename', { title: '  沐码设计  ' }).sessions[0].title, '沐码设计');
  const fork = manage('fork');
  const forkScope = { projectId: scope.projectId, sessionId: fork.selectedId };
  assert.deepEqual(result(host, 'sessions.history', { ...forkScope, before: null }).messages.map(m => [m.role, m.text]),
    [['user', 'saved prompt'], ['assistant', 'saved reply']]);
  assert.equal(result(host, 'sessions.manage', { ...forkScope, action: 'pin' }).sessions[0].pinned, true);
  assert.equal(manage('archive').sessions.length, 1);
  assert.equal(code(host, 'tasks.submit', { ...scope, requestId: 'archived', text: 'archived' }), 'not_found');
  await host.close();
  host = await launch();
  assert.equal(scopeFor(host).sessionId, forkScope.sessionId);
  const archived = projectId => result(host, 'sessions.manage', { projectId, action: 'listArchived' }).sessions;
  assert.deepEqual(archived(other.projectId), []);
  assert.deepEqual(archived(scope.projectId).map(s => s.id), [scope.sessionId]);
  assert.equal(code(host, 'sessions.manage', { ...scope, action: 'restore', projectId: other.projectId }), 'not_found');
  assert.equal(code(host, 'sessions.manage', { ...scope, action: 'listArchived' }), 'invalid_request');
  for (let i = 1; i < 16; i++) result(host, 'sessions.create', { projectId: scope.projectId, title: 'Session ' + i });
  assert.equal(code(host, 'sessions.manage', { ...scope, action: 'restore' }), 'limit');
  assert.deepEqual(archived(scope.projectId).map(s => s.id), [scope.sessionId]);
  result(host, 'sessions.manage', { ...forkScope, action: 'archive' });
  const restored = manage('restore');
  assert.equal(restored.selectedId, scope.sessionId);
  assert.deepEqual(manage('restore'), restored);
  assert.equal(result(host, 'sessions.history', { ...scope, before: null }).messages[0].text, 'saved prompt');
  await host.close();
  host = await launch();
  assert.equal(scopeFor(host).sessionId, scope.sessionId);
  assert.deepEqual(archived(scope.projectId).map(s => s.id), [forkScope.sessionId]);
});

test('first draft message is saved atomically, replayable once, and visible after restart', async t => {
  const { launch } = await profile(t, { run: async () => ({ text: 'first reply' }) });
  let host = await launch();
  const projectId = scopeFor(host).projectId;
  const other = scopeFor(host, 1).projectId;
  const scope = { projectId, sessionId: 'draft-first-checked' };
  const input = { ...scope, draft: true, requestId: 'first', text: '首条消息' };
  const imageData = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGNIn3qAJMQwqmFUw/DVAACx2bwQBikQCwAAAABJRU5ErkJggg==';
  const image = { ...scope, draft: true, batchId: 'first-image', index: 0, offset: 0, data: imageData, mime: 'image/png' };
  result(host, 'images.stage', { ...image, projectId: other });
  assert.equal(code(host, 'tasks.submit', { ...input, modelId: 'fixture-alternate', imageBatch: image.batchId }), 'not_found');
  result(host, 'images.stage', image);
  const sessions = () => result(host, 'sessions.list', { projectId }).sessions;
  assert.equal(sessions().length, 1);
  assert.equal(code(host, 'sessions.history', { ...scope, before: null }), 'not_found');
  assert.equal(code(host, 'tasks.submit', { ...input, text: '   ' }), 'invalid_request');
  assert.equal(code(host, 'tasks.submit', { ...input, modelId: 'no-model' }), 'invalid_request');
  assert.equal(code(host, 'tasks.submit', { ...input, draft: false }), 'invalid_request');
  assert.equal(sessions().length, 1);
  const commit = { ...input, modelId: 'fixture-alternate', imageBatch: image.batchId };
  const admitted = result(host, 'tasks.submit', commit);
  assert.equal(admitted.session.id, scope.sessionId);
  assert.equal(admitted.session.title, '新会话 2');
  assert.equal(sessions().length, 2);
  assert.deepEqual(result(host, 'tasks.submit', commit), { ...admitted, replayed: true });
  assert.equal(code(host, 'tasks.submit', { ...commit, projectId: other }), 'conflict');
  assert.equal(code(host, 'tasks.submit', { ...commit, requestId: 'different' }), 'conflict');
  assert.equal((await drain(host, scope, admitted.task.id)).task.status, 'succeeded');
  await host.close();
  host = await launch();
  assert.equal(sessions().length, 2);
  assert.deepEqual(result(host, 'sessions.history', { ...scope, before: null }).messages.map(m => m.text), ['首条消息', 'first reply']);
});

test('NSH images stay in their session, require a vision model and reach the real PI adapter', async t => {
  const host = await (await profile(t)).launch();
  const scope = scopeFor(host);
  const { sessionId: unrelatedSession } = scopeFor(host, 1);
  const data = 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGNIn3qAJMQwqmFUw/DVAACx2bwQBikQCwAAAABJRU5ErkJggg==';
  const image = { ...scope, batchId: 'paste', index: 0, offset: 0, data, mime: 'image/png' };
  assert.equal(code(host, 'images.stage', { ...image, sessionId: unrelatedSession }), 'not_found');
  assert.equal(code(host, 'images.stage', { ...image, mime: 'image/gif' }), 'invalid_request');
  result(host, 'images.stage', image);
  assert.equal(code(host, 'images.stage', image), 'invalid_request');
  const request = { ...scope, requestId: 'paste', text: 'N01_PASTE_IMAGE', imageBatch: 'paste' };
  assert.equal(code(host, 'tasks.submit', request), 'invalid_request');
  const picked = { ...request, modelId: 'fixture-alternate' };
  const { task } = result(host, 'tasks.submit', picked);
  assert.equal(result(host, 'tasks.submit', picked).replayed, true);
  assert.equal(code(host, 'tasks.submit', { ...picked, requestId: 'reuse' }), 'not_found');
  const done = await drain(host, scope, task.id);
  assert.equal(done.task.status, 'succeeded');
  assert.equal(done.events.filter(e => e.type === 'text_delta').map(e => e.payload.delta).join(''), 'N01_IMAGE_RECEIVED');
  result(host, 'images.stage', { ...image, batchId: 'goal-paste' });
  const goal = result(host, 'tasks.submit', { ...scope, requestId: 'goal-paste', text: 'N01_PASTE_IMAGE 目标图片验证', modelId: 'fixture-alternate', imageBatch: 'goal-paste', teamGoal: 'start' });
  const verified = await drain(host, scope, goal.task.id);
  assert.equal(verified.task.status, 'succeeded');
  assert.equal(verified.teamGoal.status, 'completed');
});

test('NSH Git workspace summaries are turn-local and contain filenames and change type', async t => {
  const host = await (await profile(t)).launch();
  execFileSync('git', ['init', '-q'], { cwd: host.trustedProjects[0].path });
  const scope = scopeFor(host);
  const { task } = result(host, 'tasks.submit', { ...scope, text: 'MOOS_FIXTURE_WRITE RESULT', requestId: 'workspace' });
  const done = await drain(host, scope, task.id);
  assert.equal(done.task.status, 'succeeded');
  assert.deepEqual(done.workspaceChanges, { files: [{ path: 'result.txt', summary: '新增' }], limited: false });
});


test('settings usage reads persisted response counters without duplicating records or exposing payloads', async t => {
  const { launch } = await profile(t, { run: async ({ emit }) => {
    const counters = { model: 'gpt-6.2-sol', inputTokens: 1000, outputTokens: 100,
      cacheReadTokens: 200, cacheWriteTokens: null, totalTokens: 1300, providerId: 'internal-site-fixture' };
    emit('usage', counters);
    emit('usage', { ...counters, kind: 'compaction' });
    return { text: 'internal-response-fixture' };
  } });
  let host = await launch();
  const usage = () => result(host, 'models.manage', { action: 'usage' }).usage;
  assert.equal(usage().totals.requests, 0);
  assert.equal(code(host, 'models.manage', { action: 'usage', path: 'foreign.sqlite' }), 'invalid_request');
  const scope = scopeFor(host);
  const { task } = result(host, 'tasks.submit', { ...scope, requestId: 'usage', text: 'private-prompt-fixture' });
  assert.equal((await drain(host, scope, task.id)).task.status, 'succeeded');
  const report = usage();
  assert.deepEqual(report.totals, { requests: 2, pricedRequests: 2, totalTokens: 2600,
    inputTokens: 2000, outputTokens: 200, cacheReadTokens: 400, cacheWriteTokens: 0,
    estimatedCny: 6040 * 6.7131 / 1_000_000 });
  assert.doesNotMatch(JSON.stringify(report), /internal-site-fixture|private-prompt-fixture|internal-response-fixture/);
  await host.close();
  host = await launch();
  assert.deepEqual(usage(), report);
});

test('persistent desktop lists scoped queued and running tasks and accepts more than 32 completed turns', async t => {
  const { launch } = await profile(t, { projectNames: ['A', 'B', 'C', 'D', 'E'], run: async ({ task, signal }) => {
    if (task.message === 'hold') await delay(10000, undefined, { signal });
    return { text: 'done' };
  } });
  let host = await launch();
  const submit = (scope, requestId, text) => result(host, 'tasks.submit', { ...scope, text, requestId }).task;
  const scopes = Array.from({ length: 5 }, (_, i) => scopeFor(host, i));
  const active = scopes.map((scope, i) => submit(scope, 'hold-' + i, 'hold'));
  const background = () => result(host, 'sessions.manage', { action: 'backgroundTasks' }).background;
  await delay(30);
  assert.deepEqual(background().map(task => [task.projectName, task.status]),
    [['A', 'running'], ['B', 'running'], ['C', 'running'], ['D', 'running'], ['E', 'queued']]);
  active.forEach((task, i) => result(host, 'tasks.cancel', { ...scopes[i], taskId: task.id }));
  await Promise.all(active.map((task, i) => drain(host, scopes[i], task.id)));
  assert.deepEqual(background(), []);
  let last;
  for (let i = 0; i < 100; ++i) {
    last = submit(scopes[0], 'success-' + i, 'ok');
    await drain(host, scopes[0], last.id);
  }
  assert.equal(submit(scopes[0], 'hold-0', 'hold').id, active[0].id);
  assert.equal(code(host, 'tasks.submit', { ...scopes[0], requestId: 'hold-0', text: 'different' }), 'conflict');
  await host.close();
  host = await launch();
  assert.equal(submit(scopes[0], 'success-99', 'ok').id, last.id);
  assert.deepEqual(background(), []);
});

test('normal task recovery after restart preserves original request, provider effort and private attachments once', async t => {
  const observed = [];
  const { root, launch } = await profile(t, { run: async input => {
    observed.push({ message: input.task.text, timeoutMs: input.task.timeoutMs, retry: input.retry, thinking: input.provider.thinkingLevel, images: input.images });
    if (!input.retry) throw new TaskFailure('timeout');
    return { text: 'success' };
  } });
  let host = await launch();
  const scope = scopeFor(host), other = scopeFor(host, 1);
  const text = 'Use the attached file and image';
  const file = Buffer.from('synthetic notes');
  const batch = { ...scope, batchId: 'test-attachments', offset: 0 };
  result(host, 'images.stage', { ...batch, index: 0, name: 'notes.txt', mime: 'application/octet-stream', data: file.toString('base64') });
  result(host, 'images.stage', { ...batch, index: 1, name: 'test.png', mime: 'image/png', data: MOCK_PNG.toString('base64') });
  const typed = result(host, 'models.manage', { action: 'save', service, model }).services[0].models[0];
  const failed = result(host, 'tasks.submit', { ...scope, text, requestId: 'failed', imageBatch: batch.batchId,
    modelId: typed.id, reasoningEffort: 'low' });
  assert.equal((await drain(host, scope, failed.task.id)).task.status, 'failed');
  assert.deepEqual(failed.assets.map(asset => asset.name), ['notes.txt', 'test.png']);
  assert.equal(code(host, 'sessions.manage', { ...other, action: 'taskAsset', taskId: failed.task.id, assetId: 0, offset: 0, reveal: false }), 'not_found');
  assert.equal(result(host, 'sessions.history', { ...scope, before: null }).lastFailure, '任务执行超时，已停止。');
  await host.close();
  const db = new DatabaseSync(join(root, 'data/desktop.sqlite'));
  try {
    db.prepare('UPDATE tasks SET timeoutMs=?, error=? WHERE id=?')
      .run(600000, '任务执行超过设定上限（10 分钟），已按设置停止', failed.task.id);
  } finally {
    db.close();
  }
  host = await launch();
  const history = result(host, 'sessions.history', { ...scope, before: null });
  assert.equal(history.retryTaskId, failed.task.id);
  assert.equal(history.lastFailure, '任务已达到 10 分钟时限。');
  assert.deepEqual(history.messages[0].localAssets, failed.assets);
  assert.deepEqual(Buffer.from(result(host, 'sessions.manage', { ...scope, action: 'taskAsset', taskId: failed.task.id,
    assetId: 0, offset: 0, reveal: false }).asset.data, 'base64'), file);
  const retry = { ...scope, text: '继续上次任务', requestId: 'retry', retryOf: failed.task.id };
  assert.equal(code(host, 'tasks.submit', { ...retry, text: 'arbitrary' }), 'invalid_request');
  const resumed = result(host, 'tasks.submit', retry);
  assert.equal(result(host, 'tasks.submit', retry).task.id, resumed.task.id);
  assert.equal((await drain(host, scope, resumed.task.id)).task.status, 'succeeded');
  assert.equal(code(host, 'tasks.submit', { ...retry, requestId: 'another' }), 'conflict');
  assert.equal(observed.length, 2);
  for (const [index, entry] of observed.entries()) {
    assert.equal(entry.timeoutMs, DEFAULT_TASK_TIMEOUT_MS);
    assert.equal(entry.retry, index === 1);
    assert.equal(entry.thinking, 'low');
    assert.match(entry.message, /^Use the attached file and image/);
    assert.deepEqual(Buffer.from(entry.images[0].data, 'base64'), MOCK_PNG);
    const filename = /\.moos-uploads\/[-a-z0-9.]+/i.exec(entry.message)[0];
    const workspace = result(host, 'sessions.list', { projectId: scope.projectId }).sessions[0].preview.workspacePath;
    assert.deepEqual(await readFile(join(workspace, filename)), file);
  }
});

test('chat file links resolve only in the clicked session workspace, before handing off to Finder', async t => {
  const revealed = [];
  const { launch } = await profile(t, { revealLink: async path => {
    revealed.push(path);
    if (path.endsWith('finder-failure.txt')) throw Error('synthetic Finder failure');
  } });
  const host = await launch(), scope = scopeFor(host), other = scopeFor(host, 1);
  const workspace = host.trustedProjects[0].path, outside = host.trustedProjects[1].path;
  const dir = join(workspace, '项目资料'), file = join(dir, '报告 50% #1.md');
  await mkdir(dir);
  for (const target of [file, join(outside, 'secret.md'), join(workspace, 'literal%20.md'),
    join(workspace, 'README.md'), join(workspace, 'README.md:12'), join(workspace, 'finder-failure.txt')]) await writeFile(target, 'synthetic');
  await symlink(outside, join(workspace, 'outside'));
  await symlink(dir, join(workspace, 'alias'));
  const open = (href, params = scope) => call(host, 'sessions.manage', { ...params, action: 'workspaceLink', href });
  for (const [href, target] of [
    [pathToFileURL(file).href, file], [pathToFileURL(file).href.replace('file:///', 'file://localhost/'), file],
    [encodeURI(file).replace('#', '%23') + '#L5', file], ['./项目资料/报告%2050%25%20%231.md', file],
    ['./项目资料/', dir], [pathToFileURL(workspace).href, workspace], ['literal%2520.md', join(workspace, 'literal%20.md')],
    ['README.md:12', join(workspace, 'README.md:12')], ['README.md:12:4', join(workspace, 'README.md')],
  ]) {
    assert.deepEqual(await open(href), { version: 1, id: 'check', ok: true, result: { sessions: [] } }, href);
    assert.equal(revealed.pop(), target);
  }
  for (const href of ['missing.md', join(outside, 'secret.md'), 'outside/secret.md', 'alias/', pathToFileURL(join(outside, 'secret.md')).href]) {
    assert.equal((await open(href)).error.code, 'not_found', href);
  }
  for (const href of ['../secret.md', '%2e%2e/secret.md', 'a/%2E%2e/secret.md', 'a%2Fb.md', '%00', '%ZZ', 'file://remote.example/path',
    '//remote.example/path', 'file:relative', 'file:////tmp/a', 'javascript:123', 'data:text/plain,x', 'https://example.invalid/']) {
    assert.equal((await open(href)).error.code, 'invalid_request', href);
  }
  assert.equal((await open(file, other)).error.code, 'invalid_request'); // literal % needs URL encoding
  assert.equal((await open(pathToFileURL(file).href, other)).error.code, 'not_found');
  assert.equal((await open('README.md', { projectId: scope.projectId, sessionId: other.sessionId })).error.code, 'not_found');
  assert.equal((await open('README.md', { ...scope, opener: 'other' })).error.code, 'invalid_request');
  assert.deepEqual(revealed, []);
  assert.equal((await open('finder-failure.txt')).error.code, 'internal');
  assert.deepEqual(revealed, [join(workspace, 'finder-failure.txt')]);
});

test('workspace file operations, durable trajectory, exported log and long Unicode text are scoped', async t => {
  const long = '🧭汉字\n'.repeat(9800);
  const { launch } = await profile(t, { run: async ({ emit }) => {
    emit('tool_start', { toolCallId: 't', toolName: 'bash', args: { command: 'git status --token=PRIVATE_PROBE_TOKEN' } });
    emit('tool_end', { toolCallId: 't', toolName: 'bash', isError: false });
    return { text: long };
  } });
  let host = await launch();
  const scope = scopeFor(host), other = scopeFor(host, 1);
  const workspace = result(host, 'sessions.list', { projectId: scope.projectId }).sessions[0].preview.workspacePath;
  await writeFile(join(workspace, 'notes.txt'), 'a scoped file');
  await symlink('/tmp', join(workspace, 'link'));
  const manage = (action, extra = {}) => result(host, 'sessions.manage', { ...scope, action, ...extra });
  assert.deepEqual(manage('workspaceDirectory', { path: '', offset: 0 }).directory.entries,
    [{ name: 'notes.txt', directory: false }]);
  assert.equal(manage('workspacePreview', { path: 'notes.txt' }).file.text, 'a scoped file');
  assert.equal(Buffer.from(manage('workspaceAttachment', { path: 'notes.txt', offset: 0 }).attachment.data, 'base64').toString(), 'a scoped file');
  for (const path of ['../notes.txt', '/etc/passwd', 'link']) {
    assert.equal(call(host, 'sessions.manage', { ...scope, action: 'workspacePreview', path }).ok, false);
  }
  const { task } = result(host, 'tasks.submit', { ...scope, text: 'long message', requestId: 'long-message' });
  await drain(host, scope, task.id);
  await host.close(); host = await launch();
  const records = manage('trajectoryTasks').trajectoryTasks;
  assert.equal(records[0].id, task.id);
  const trace = manage('trajectoryEvents', { taskId: task.id, after: 0 }).trajectory;
  assert.deepEqual(trace.events.map(event => event.label), ['git status', 'bash']);
  assert.ok(!JSON.stringify(trace).includes('PRIVATE_PROBE_TOKEN'));
  const { logFile } = manage('exportLog');
  const log = await readFile(join(workspace, logFile), 'utf8');
  assert.match(log, /tool_start/);
  assert.doesNotMatch(log, /PRIVATE_PROBE_TOKEN|long message|汉字/);
  const item = result(host, 'sessions.history', { ...scope, before: null }).messages.at(-1);
  assert.equal([...item.text].length, 4096);
  assert.equal(item.truncated, true);
  let complete = item.text;
  for (let offset = 4096;;) {
    const chunk = manage('messageText', { messageId: item.id, offset }).messageText;
    complete += chunk.text; offset = chunk.next;
    if (chunk.end) break;
  }
  assert.equal(complete, long);
  assert.equal(code(host, 'sessions.manage', { ...other, action: 'messageText', messageId: item.id, offset: 0 }), 'not_found');
});

test('execution preferences are read in the selected tasks and stay disabled until explicitly saved', async t => {
  const observed = [], liveEnabled = [];
  const { launch } = await profile(t, { computerHelperPath: process.execPath, run: async input => {
    liveEnabled.push(input.desktop?.isEnabled);
    observed.push({ mode: input.permissions.getMode(), desktop: input.desktop ? { helperPath: input.desktop.helperPath, mode: input.desktop.mode, enabled: input.desktop.isEnabled() } : undefined, allowed: input.sessionPolicy.allowDesktopTools });
    return { text: 'policy sample' };
  } });
  let host = await launch();
  const scope = scopeFor(host);
  const status = () => result(host, 'models.manage', { action: 'execution-status' }).execution;
  assert.deepEqual(status(), { mode: 'workspace-write', desktopEnabled: false, desktopAvailable: true });
  const first = result(host, 'tasks.submit', { ...scope, text: 'policy-a', requestId: 'policy-a' }).task;
  assert.equal(code(host, 'models.manage', { action: 'execution-save', mode: 'wrong', desktopEnabled: true }), 'invalid_request');
  assert.equal((await drain(host, scope, first.id)).task.status, 'succeeded');
  assert.equal(liveEnabled[0](), false);
  result(host, 'models.manage', { action: 'execution-save', mode: 'danger-full-access', desktopEnabled: true });
  assert.equal(liveEnabled[0](), true); // Plugin state is live; command permissions remain task-scoped.
  const second = result(host, 'tasks.submit', { ...scope, text: 'policy-b', requestId: 'policy-b' }).task;
  for (const task of [second]) assert.equal((await drain(host, scope, task.id)).task.status, 'succeeded');
  assert.deepEqual(observed, [
    { mode: 'workspace-write', desktop: { helperPath: process.execPath, mode: 'background', enabled: false }, allowed: false },
    { mode: 'danger-full-access', desktop: { helperPath: process.execPath, mode: 'background', enabled: true }, allowed: true },
  ]);
  await host.close(); host = await launch();
  assert.deepEqual(status(), { mode: 'danger-full-access', desktopEnabled: true, desktopAvailable: true });
});


test('desktop permission settings recheck both grants read-only and distinguish probe failures', async t => {
  const { launch } = await profile(t);
  const noHelper = await launch();
  const request = { action: 'execution-permissions' };
  assert.deepEqual(result(noHelper, 'models.manage', request), { desktopPermissions: { status: 'unavailable' } });
  await noHelper.close();

  const root = await realpath(await mkdtemp(join(tmpdir(), 'n01-permissions-helper-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const binary = join(root, 'read-only-permissions');
  const stub = payload => writeFile(binary, [
    '#!' + process.execPath,
    "const readline = require('node:readline');",
    "readline.createInterface({input:process.stdin}).on('line', line => { const p=JSON.parse(line); process.stdout.write(JSON.stringify({version:1,id:p.id,ok:true,result:{protocolVersion:1,backgroundOnly:true,permissions:" + JSON.stringify(payload) + "}})+'\\n'); });", '',
  ].join('\n'), { mode: 0o700 });
  await stub({ screenCaptureGranted: false, accessibilityGranted: true });
  const fixture = await profile(t, { computerHelperPath: binary });
  const host = await fixture.launch();
  const settings = () => result(host, 'models.manage', { action: 'execution-status' }).execution;
  const probe = async () => {
    const response = await call(host, 'models.manage', request);
    assert.equal(response.ok, true);
    return response.result.desktopPermissions;
  };
  const before = settings();
  assert.equal(code(host, 'models.manage', { ...request, path: binary }), 'invalid_request');
  assert.deepEqual(await probe(), { status: 'ready', screenCaptureGranted: false, accessibilityGranted: true });
  await stub({ helperVersion: '2', screenCaptureGranted: true, accessibilityGranted: false });
  assert.deepEqual(await probe(), { status: 'ready', helperVersion: '2', screenCaptureGranted: true, accessibilityGranted: false });
  await stub({ helperVersion: '2', screenCaptureGranted: true, accessibilityGranted: 'unknown' });
  assert.deepEqual(await probe(), { status: 'unknown' });
  assert.deepEqual(settings(), before);
});

test('native folder admission is opt-in, canonical, persistent and scoped to the selected workspace', async t => {
  const { root, launch } = await profile(t, { workspaceFolders: true, run: async ({ project, task }) => {
    await writeFile(join(project.path, 'fixture.txt'), task.text);
    return { text: 'isolated directory verified' };
  } });
  const siblings = await realpath(await mkdtemp(join(tmpdir(), 'n01-picked-')));
  t.after(() => rm(siblings, { recursive: true, force: true }));
  const selected = join(siblings, '中文 工作区');
  const alias = join(siblings, 'alias');
  const file = join(siblings, 'not-a-directory');
  await mkdir(selected);
  await symlink(selected, alias);
  await writeFile(file, 'isolated');
  let host = await launch();
  const adopt = (path, extra = {}) => call(host, 'projects.adopt', { path, ...extra });
  const first = scopeFor(host);
  assert.equal(result(host, 'projects.list').workspaceFolders, true);
  for (const [path, expected] of [[file, 'not_found'], [join(siblings, 'missing'), 'not_found'], ['relative', 'invalid_request'], [root, 'invalid_request'], [join(root, '..'), 'invalid_request']]) {
    assert.equal((await adopt(path)).error?.code, expected, path);
  }
  await mkdir(join(root, 'secret-fixture'));
  assert.equal((await adopt(join(root, 'secret-fixture'))).error.code, 'invalid_request');
  assert.equal((await adopt(selected, { projectId: first.projectId })).error.code, 'invalid_request');
  assert.equal(code(host, 'projects.choose'), 'unsupported_method');
  const admission = adopt(alias);
  assert.equal((await adopt(selected)).error.code, 'conflict');
  const { result: { project } } = await admission;
  assert.deepEqual(project, { id: project.id, name: '中文 工作区', path: selected });
  assert.deepEqual((await adopt(selected)).result.project, project);
  assert.equal(result(host, 'projects.list').projects.length, 3);
  assert.deepEqual(result(host, 'sessions.list', { projectId: project.id, forDraft: true }).sessions, []);
  await host.close();
  host = await launch();
  assert.deepEqual(result(host, 'projects.list').projects.at(-1), project);
  const scope = { projectId: project.id, sessionId: 'draft-folder-picked-001' };
  assert.equal(code(host, 'sessions.history', { projectId: project.id, sessionId: first.sessionId, before: null }), 'not_found');
  const accepted = result(host, 'tasks.submit', { ...scope, requestId: 'folder-first', draft: true, text: 'selected directory' });
  assert.equal(accepted.session.projectId, project.id);
  assert.equal((await drain(host, scope, accepted.task.id)).task.status, 'succeeded');
  assert.equal(await readFile(join(selected, 'fixture.txt'), 'utf8'), 'selected directory');
  await host.close();
  host = await launch();
  assert.ok(result(host, 'sessions.history', { ...scope, before: null }).messages.length);
  for (let index = 0; index < 31; index++) {
    const folder = join(siblings, 'extra-' + index);
    await mkdir(folder);
    const response = await adopt(folder);
    assert.equal(response.ok, true, JSON.stringify(response.error));
  }
  await host.close();
  host = await launch();
  const firstPage = result(host, 'projects.list');
  const lastPage = result(host, 'projects.list', { offset: firstPage.nextOffset });
  assert.equal(firstPage.projects.length, 32);
  assert.equal(firstPage.nextOffset, 32);
  assert.deepEqual(lastPage.projects.map(p => p.name), ['extra-29', 'extra-30']);
  assert.equal(lastPage.nextOffset, undefined);
  assert.deepEqual(result(host, 'sessions.list', { projectId: lastPage.projects[1].id, forDraft: true }).sessions, []);
  const lastScope = { projectId: lastPage.projects[1].id, sessionId: 'draft-folder-picked-last' };
  const lastTask = result(host, 'tasks.submit', { ...lastScope, requestId: 'last-folder', draft: true, text: 'last directory' });
  assert.equal((await drain(host, lastScope, lastTask.task.id)).task.status, 'succeeded');
  assert.equal(await readFile(join(siblings, 'extra-30', 'fixture.txt'), 'utf8'), 'last directory');
  for (const offset of [null, -1, 35, 1.5, '32']) assert.equal(code(host, 'projects.list', { offset }), 'invalid_request');
  assert.deepEqual((await adopt(alias)).result.project, project);
  await rm(selected, { recursive: true });
  await symlink(siblings, selected);
  assert.equal(code(host, 'sessions.list', { projectId: project.id, forDraft: true }), 'not_found');
  assert.equal(code(host, 'tasks.submit', { ...scope, requestId: 'folder-stale', text: 'not executed' }), 'not_found');
  assert.equal(result(host, 'sessions.list', { projectId: project.id }).sessions[0].id, scope.sessionId);
  await host.close();
  const ordinary = await startDesktopHost();
  t.after(() => ordinary.close());
  assert.equal((await call(ordinary, 'projects.adopt', { path: siblings })).error.code, 'unsupported_method');
  assert.equal(result(ordinary, 'projects.list').workspaceFolders, undefined);
});

test('a provider rejection keeps its safe original message in live task and reopened history', async t => {
  const { launch } = await profile(t, { run: async () => {
    throw new TaskFailure('rate_limit', 'HTTP 429: Rate limit reached: tokens per minute');
  } });
  const host = await launch();
  const scope = scopeFor(host);
  const { task } = result(host, 'tasks.submit', { ...scope, text: 'synthetic image rejection', requestId: 'error-details' });
  const page = await drain(host, scope, task.id);
  assert.equal(page.task.status, 'failed');
  assert.match(page.task.errorMessage, /每分钟 Token/);
  assert.match(page.task.errorMessage, /HTTP 429/);
  const history = result(host, 'sessions.history', { ...scope, before: null });
  assert.match(history.lastFailure, /tokens per minute/);
});

test('workspace archive preserves sessions, messages and active tasks, restores original visibility after reopening', async t => {
 let release; const gate=new Promise(r=>{release=r});t.after(()=>release());
 const {launch}=await profile(t,{run:async()=>{await gate;return {text:'archive-safe-result'};}});
 let host=await launch();const projects=result(host,'projects.list',{}).projects,scope=scopeFor(host);
 const extra=result(host,'sessions.create',{projectId:scope.projectId,title:'单独归档的会话'}).session;
 result(host,'sessions.manage',{projectId:scope.projectId,sessionId:extra.id,action:'archive'});
 const task=result(host,'tasks.submit',{...scope,text:'继续执行',requestId:'workspace-archive-active'}).task;
 result(host,'sessions.manage',{action:'archiveProject',projectId:scope.projectId});
 assert.equal(result(host,'projects.list',{}).projects.some(p=>p.id===scope.projectId),false);
 assert.equal(result(host,'sessions.manage',{action:'listArchivedProjects',offset:0}).archivedProjects[0].id,scope.projectId);
 assert.equal(result(host,'sessions.list',{projectId:scope.projectId}).sessions.some(s=>s.id===scope.sessionId),true);
 assert.equal(result(host,'sessions.manage',{action:'listArchived',projectId:scope.projectId}).sessions[0].id,extra.id);
 release();assert.equal((await drain(host,scope,task.id)).task.status,'succeeded');
 await host.close();host=await launch();assert.equal(result(host,'projects.list',{}).projects.length,projects.length-1);
 result(host,'sessions.manage',{action:'restoreProject',projectId:scope.projectId});
 assert.equal(result(host,'projects.list',{}).projects[0].id,scope.projectId);
 assert.equal(result(host,'sessions.manage',{action:'listArchived',projectId:scope.projectId}).sessions[0].id,extra.id);
 assert.ok(result(host,'sessions.history',{...scope,before:null}).messages.some(m=>m.text==='archive-safe-result'));
 for(const p of projects)result(host,'sessions.manage',{action:'archiveProject',projectId:p.id});
 assert.deepEqual(result(host,'projects.list',{}).projects,[]);
 assert.equal(result(host,'sessions.manage',{action:'listArchivedProjects',offset:0}).archivedProjects.length,projects.length);
 assert.equal(code(host,'sessions.manage',{action:'restoreProject',projectId:'foreign'}),'not_found');
 assert.equal(code(host,'sessions.manage',{action:'archiveProject',projectId:scope.projectId,sessionId:scope.sessionId}),'invalid_request');
 assert.equal(code(host,'sessions.manage',{action:'listArchivedProjects',offset:-1}),'invalid_request');
});

test('workspace archive pagination follows the visible registry and corrupt flags are never silently reset', async t => {
 const {root,launch}=await profile(t,{projectNames:Array.from({length:35},(_,i)=>'Workspace '+i)});const host=await launch();
 const first=result(host,'projects.list',{}),second=result(host,'projects.list',{offset:first.nextOffset});const all=[...first.projects,...second.projects];assert.equal(all.length,35);
 for(const p of all)result(host,'sessions.manage',{action:'archiveProject',projectId:p.id});
 const archived=result(host,'sessions.manage',{action:'listArchivedProjects',offset:0});assert.equal(archived.archivedProjects.length,32);assert.equal(archived.nextOffset,32);
 const tail=result(host,'sessions.manage',{action:'listArchivedProjects',offset:archived.nextOffset});assert.equal(tail.archivedProjects.length,3);assert.equal(tail.nextOffset,undefined);
 for(const p of all.slice(0,33))result(host,'sessions.manage',{action:'restoreProject',projectId:p.id});
 assert.equal(result(host,'projects.list',{}).nextOffset,32);assert.equal(result(host,'projects.list',{offset:32}).projects.length,1);
 const db=new DatabaseSync(join(root,'data/desktop.sqlite'));t.after(()=>db.close());
 db.prepare('UPDATE settings SET value=? WHERE key=?').run('{broken','desktop.workspace.archive.'+all[0].id);
 assert.equal(code(host,'projects.list',{}),'internal');
 assert.equal(code(host,'sessions.manage',{action:'restoreProject',projectId:all[0].id}),'internal');
 assert.equal(db.prepare('SELECT value FROM settings WHERE key=?').get('desktop.workspace.archive.'+all[0].id).value,'{broken');
});

test('model defaults persist an exact service/model and effort without exposing or changing keys', async t => {
 let release;const gate=new Promise(r=>{release=r});t.after(()=>release());const observed=[];
 const {root,launch}=await profile(t,{run:async input=>{observed.push({model:input.provider.id,level:input.provider.thinkingLevel});if(observed.length===1)await gate;return {text:'default-route-checked'};}});let host=await launch();
 const first=result(host,'models.manage',{action:'save',service,model});const a=first.services[0].models[0];
 const added=result(host,'models.manage',{action:'save',service:{...service,name:'Second relay'},model:{...model,label:'Same ID on second relay'}});const b=added.services[1].models[0];assert.notEqual(a.id,b.id);
 const file=join(root,'private/credentials.json');const before=JSON.parse(await readFile(file,'utf8'));
 const activeScope=scopeFor(host),active=result(host,'tasks.submit',{...activeScope,text:'active-default-before',requestId:'active-before-default',modelId:a.id,reasoningEffort:'high'}).task;
 for(let n=0;n<200&&!observed.length;n++)await delay(5);assert.equal(observed[0]?.level,'high');
 assert.equal(result(host,'tasks.events',{...activeScope,taskId:active.id,cursor:null,limit:1}).task.status,'running');
 const chosen=result(host,'models.manage',{action:'setDefault',modelId:b.id,reasoningEffort:'low'});
 assert.equal(chosen.models.defaultId,b.id);assert.equal(chosen.models.options.find(m=>m.id===b.id).reasoning.defaultId,'low');
 assert.equal(chosen.services[1].models[0].defaultEffort,'low');assert.ok(!JSON.stringify(chosen).includes(service.apiKey));
 const nextScope=scopeFor(host,1),next=result(host,'tasks.submit',{...nextScope,text:'use-new-default',requestId:'next-after-default'}).task;
 assert.equal((await drain(host,nextScope,next.id)).task.status,'succeeded');assert.deepEqual(observed,[{model:a.id,level:'high'},{model:b.id,level:'low'}]);
 release();assert.equal((await drain(host,activeScope,active.id)).task.status,'succeeded');
 const after=JSON.parse(await readFile(file,'utf8'));assert.deepEqual(after.groups.map(g=>g.apiKey),before.groups.map(g=>g.apiKey));assert.deepEqual(after.groups[0],before.groups[0]);
 const frozen=await readFile(file,'utf8');
 for(const params of [{modelId:'foreign',reasoningEffort:'low'},{modelId:b.id,reasoningEffort:'max'},{modelId:b.id,reasoningEffort:'low',global:'yes'}])assert.ok(code(host,'models.manage',{action:'setDefault',...params}));
 assert.equal(await readFile(file,'utf8'),frozen);
 await host.close();host=await launch();const reopened=result(host,'models.manage',{action:'list'});assert.equal(reopened.models.defaultId,b.id);assert.equal(reopened.services[1].models[0].defaultEffort,'low');
 assert.equal(reopened.services[0].models[0].defaultEffort,a.defaultEffort);
});
