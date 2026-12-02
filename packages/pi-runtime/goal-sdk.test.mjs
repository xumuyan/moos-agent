import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { skillStore } from './skill-store.mjs';
import { runPiGoal } from './goal-runtime.mjs';

// Actual PI SDK + real local file tools; only the model service is synthetic.
test('real PI goal writes a file then independently reads and verifies it before completion', { timeout: 60000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'muma-goal-sdk-'));
  const workspace = join(root, 'workspace'); await mkdir(workspace);
  const skillSource = join(root, 'skill-source'); await mkdir(skillSource);
  await writeFile(join(skillSource, 'SKILL.md'), '---\nname: goal-fixture\ndescription: Fixture instructions for work and independent verification.\n---\nCheck actual evidence.\n');
  await skillStore(join(root, 'sessions', 'skills')).install({ cwd: workspace, scope: 'project', source: skillSource });
  const controller = new AbortController();
  const deadline = setTimeout(() => controller.abort(), 45000);
  let requests = 0;
  const server = createServer(async (req, res) => {
    try {
      let raw = ''; for await (const chunk of req) raw += chunk;
      const input = JSON.parse(raw);
      assert.ok(JSON.stringify(input.messages).includes('goal-fixture'), 'both worker and audit must receive the current project skill');
      const index = input.messages.findLastIndex(item => item.role === 'user');
      const results = input.messages.slice(index + 1).filter(item => item.role === 'tool');
      const auditing = input.tools?.some(tool => tool.function?.name === 'goal_verdict');
      let name, args;
      if (!results.length) { name = auditing ? 'read' : 'write'; args = auditing ? { path: 'goal.txt' } : { path: 'goal.txt', content: 'verified-goal\n' }; }
      else if (auditing && results.length === 1) {
        name = 'goal_verdict'; args = { coversObjective: true, summary: '独立读取已核实文件内容',
          checks: [{ requirement: '创建内容为verified-goal的goal.txt并验证', passed: true, evidence: [results[0].tool_call_id] }] };
      }
      const id = `goal-fixture-${++requests}`;
      const chunk = (delta, finish_reason = null, usage) => res.write('data: ' + JSON.stringify({
        id, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason }], ...(usage && { usage }),
      }) + '\n\n');
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      if (name) {
        chunk({ tool_calls: [{ index: 0, id, type: 'function', function: { name, arguments: JSON.stringify(args) } }] });
        chunk({}, 'tool_calls');
      } else { chunk({ content: auditing ? '独立验收结束' : '真实文件已经写入' }); chunk({}, 'stop'); }
      chunk({}, null, { prompt_tokens: 40, completion_tokens: 10, total_tokens: 50 });
      res.end('data: [DONE]\n\n');
    } catch { res.writeHead(500); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { clearTimeout(deadline); controller.abort(); server.closeAllConnections();
    await new Promise(resolve => server.close(resolve)); await rm(root, { recursive: true, force: true }); });
  const goal = { id: 'goal-sdk', objective: '创建内容为verified-goal的goal.txt并验证', round: 0 };
  const events = [];
  const result = await runPiGoal({ task: { id: 'task-goal-sdk', timeoutMs: 600000 },
    project: { path: workspace }, conversation: { id: 'goal-sdk-chat' }, dataDir: join(root, 'sessions'),
    provider: { id: 'fixture', name: 'Local goal fixture', model: 'fixture-model', api: 'openai-completions',
      baseUrl: `http://127.0.0.1:${server.address().port}/v1`, contextWindow: 128000, maxTokens: 2048 },
    apiKey: 'public-local-fixture-only', imageGen: null, signal: controller.signal,
    permissions: { getMode: () => 'workspace-write' }, sessionPolicy: { allowedTools: ['read', 'write'] },
    emit: (type, payload) => events.push({ type, payload }),
  }, goal, patch => Object.assign(goal, patch));
  assert.equal(await readFile(join(workspace, 'goal.txt'), 'utf8'), 'verified-goal\n');
  assert.equal(goal.phase, 'verified'); assert.equal(goal.round, 1);
  assert.match(result.text, /独立读取已核实/);
  assert.ok(events.some(e => e.type === 'tool_end' && e.payload.toolName === 'write' && e.payload.isError === false));
  assert.ok(events.some(e => e.type === 'tool_end' && e.payload.toolName === 'read' && e.payload.isError === false && e.payload.phase === 'checking'));
  assert.ok(events.some(e => e.type === 'text_delta' && e.payload.phase === 'working'));
  assert.equal(requests, 5);
});
