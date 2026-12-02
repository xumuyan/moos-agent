import test from 'node:test';
import assert from 'node:assert/strict';
import { runPiGoal } from './goal-runtime.mjs';
import { TaskFailure } from '../../services/agent/errors.mjs';

function fixture() {
  const controller = new AbortController(), events = [];
  const goal = { id: 'goal-1', objective: '实现并验证全部要求', round: 0 };
  const options = { task: { id: 'task-1' }, conversation: { id: 'session-1' }, signal: controller.signal,
    sessionPolicy: { allowedTools: ['read', 'write', 'bash'] }, emit: (type, payload) => events.push({ type, payload }) };
  const updates = [];
  return { controller, events, goal, options, updates, update(patch) { updates.push(patch); Object.assign(goal, patch); } };
}
async function verdict(options, { passed = true, evidence = true, failed = false, summary = '核实完整目标', wrongEvidence = false, toolName = 'bash' } = {}) {
  if (evidence) options.emit('tool_end', { toolName, toolCallId: 'check', isError: failed });
  const report = options.sessionPolicy.customTools.find(t => t.name === 'goal_verdict');
  await report.execute('report', { coversObjective: true, summary,
    checks: [{ requirement: '完整目标的全部要求', passed, evidence: wrongEvidence ? ['foreign'] : evidence ? ['check'] : [] }] }, options.signal);
  return { text: summary };
}

test('goal streams work and repeats the same gap until independent evidence passes, without token or round budgets', async () => {
  const box = fixture(); let work = 0, audit = 0;
  const run = async options => {
    assert.equal(options.sessionPolicy.persistentGoal, true);
    if (options.sessionPolicy.customTools?.some(t => t.name === 'goal_verdict')) {
      audit++; return verdict(options, { passed: audit === 12, summary: '仍需补齐同一个验收条件' });
    }
    work++; assert.equal(options.conversation.id, 'session-1');
    options.emit('text_delta', { delta: '本轮真实进展' });
    options.emit('usage', { inputTokens: 3000000, outputTokens: 100 });
    return { text: '实现结果，仅供独立核验' };
  };
  const answer = await runPiGoal(box.options, box.goal, box.update, { run });
  assert.equal(work, 12); assert.equal(audit, 12);
  assert.equal(box.goal.phase, 'verified'); assert.equal(box.goal.round, 12);
  assert.ok(answer.text.includes('仍需补齐'));
  assert.equal(box.events.filter(e => e.type === 'text_delta' && e.payload.phase === 'working').length, 12);
  assert.equal(box.goal.usage.inputTokens, 36000000);
  assert.equal(box.goal.usage.requests, 12);
  const auditEvent = box.events.findLast(e => e.type === 'tool_end' && e.payload.phase === 'checking');
  assert.deepEqual(box.goal.checks[0].evidence, [auditEvent.payload.toolCallId]);
  assert.ok(auditEvent.payload.toolCallId.length < 200);
});

test('goal audit accepts a fresh background window observation as GUI evidence', async () => {
  const box = fixture();
  await runPiGoal(box.options, box.goal, box.update, { run: async options => {
    if (!options.sessionPolicy.customTools?.length) return { text: '后台操作结束，等待核验' };
    return verdict(options, { toolName: 'desktop_backgroundobserve' });
  } });
  assert.equal(box.goal.phase, 'verified');
  const observation = box.events.findLast(e => e.type === 'tool_end' && e.payload.toolName === 'desktop_backgroundobserve');
  assert.deepEqual(box.goal.checks[0].evidence, [observation.payload.toolCallId]);
});

test('success prose and a verdict without successful current audit evidence never complete a goal', async () => {
  const box = fixture(); let audits = 0;
  await assert.rejects(runPiGoal(box.options, box.goal, box.update, { run: async options => {
    if (!options.sessionPolicy.customTools?.length) return { text: '全部完成' };
    audits++;
    if (audits === 1) return { text: '没有调用验收工具但声称成功' };
    if (audits === 2) { await assert.rejects(verdict(options, { evidence: false }), /evidence/); return { text: '缺少证据' }; }
    if (audits === 3) { await assert.rejects(verdict(options, { wrongEvidence: true }), /evidence/); return { text: '外部工具 ID' }; }
    box.controller.abort(); return { text: '停止' };
  } }), /abort/i);
  assert.equal(audits, 4); assert.notEqual(box.goal.phase, 'verified');
});

test('failed checks and work performed after a verdict invalidate completion', async () => {
  const box = fixture(); let audits = 0;
  const result = await runPiGoal(box.options, box.goal, box.update, { run: async options => {
    if (!options.sessionPolicy.customTools?.length) return { text: '产物' };
    audits++;
    if (audits === 1) { await assert.rejects(verdict(options, { failed: true }), /evidence/); return { text: '失败' }; }
    const result = await verdict(options);
    if (audits === 2) options.emit('tool_end', { toolName: 'write', toolCallId: 'late-edit', isError: false });
    return result;
  } });
  assert.equal(audits, 3); assert.equal(box.goal.phase, 'verified'); assert.ok(result.text);
});

test('network recovery continues the same session with cancellable backoff and retains useful output', async () => {
  const box = fixture(); let calls = 0; const delays = [];
  const answer = await runPiGoal(box.options, box.goal, box.update, { delay: async ms => delays.push(ms), run: async options => {
    if (options.sessionPolicy.customTools?.length) return verdict(options);
    calls++;
    if (calls <= 4) { options.emit('text_delta', { delta: '已观察现状' }); throw new TaskFailure('network'); }
    assert.match(options.task.text, /已有/); return { text: '恢复成功' };
  } });
  assert.deepEqual(delays, [1000, 2000, 4000, 60000]);
  assert.equal(box.events.filter(e => e.type === 'goal_notice' && e.payload.errorCode === 'network').length, 4);
  assert.equal(calls, 5); assert.equal(box.goal.phase, 'verified'); assert.ok(answer.text);
  assert.ok(box.updates.some(p => p.phase === 'waiting'));
});

test('manual stop cancels retry wait and rejects late events without more requests', async () => {
  const box = fixture(); let calls = 0;
  await assert.rejects(runPiGoal(box.options, box.goal, box.update, { delay: async (_ms, signal) => {
    box.controller.abort(); signal.throwIfAborted();
  }, run: async options => { calls++; throw new TaskFailure('rate_limit'); } }), /abort/i);
  assert.equal(calls, 1); assert.notEqual(box.goal.phase, 'verified');
});

test('authentication failure records an actionable waiting state and does not blindly retry', async () => {
  const box = fixture(); let calls = 0;
  await assert.rejects(runPiGoal(box.options, box.goal, box.update, { run: async () => {
    calls++; throw new TaskFailure('auth');
  } }), e => e.code === 'auth');
  assert.equal(calls, 1); assert.equal(box.goal.phase, 'waiting'); assert.equal(box.goal.errorCode, 'auth');
});

test('late output from a finished turn cannot enter the next audit or the completed goal', async () => {
  const box = fixture(); let stale;
  await runPiGoal(box.options, box.goal, box.update, { run: async options => {
    if (!options.sessionPolicy.customTools?.length) { stale = options.emit; return { text: '实际成果' }; }
    stale('text_delta', { delta: '迟到旧消息' });
    return verdict(options);
  } });
  stale('text_delta', { delta: '迟到旧消息' });
  assert.ok(!box.events.some(e => e.payload.delta === '迟到旧消息'));
});

test('a runner that returns success after manual stop cannot start verification or mark completion', async () => {
  const box = fixture(); let calls = 0;
  await assert.rejects(runPiGoal(box.options, box.goal, box.update, { run: async options => {
    calls++; box.controller.abort(); options.emit('text_delta', { delta: '停止后的成功声明' });
    return { text: '成功' };
  } }), /abort/i);
  assert.equal(calls, 1); assert.notEqual(box.goal.phase, 'verified');
  assert.ok(!box.events.some(e => e.payload.delta === '停止后的成功声明'));
});

test('updated objective after work is applied before verification rather than completing the old goal', async () => {
  const box = fixture(); let workers = 0, audits = 0;
  await runPiGoal(box.options, box.goal, box.update, { run: async options => {
    if (options.sessionPolicy.customTools?.length) { audits++; return verdict(options); }
    workers++;
    if (workers === 1) { box.goal.objective += '，并完成新增要求'; box.goal.revision = 1; }
    else assert.match(options.task.text, /新增要求/);
    return { text: '本轮成果' };
  } });
  assert.equal(workers, 2); assert.equal(audits, 1); assert.equal(box.goal.phase, 'verified');
});

test('objective changes during an audit invalidate its success and require a fresh complete audit', async () => {
  const box = fixture(); let audits = 0;
  await runPiGoal(box.options, box.goal, box.update, { run: async options => {
    if (!options.sessionPolicy.customTools?.length) return { text: '本轮成果' };
    const answer = await verdict(options);
    if (++audits === 1) { box.goal.objective += '，新增验收条件'; box.goal.revision = 1; }
    return answer;
  } });
  assert.equal(audits, 2); assert.equal(box.goal.round, 2);
  assert.ok(box.events.some(e => e.type === 'goal_notice' && e.payload.errorCode === 'goal_updated'));
});

test('a local tool failure can recover without stopping the goal or replaying completed work blindly', async () => {
  const box = fixture(); let workers = 0;
  await runPiGoal(box.options, box.goal, box.update, { delay: async () => {}, run: async options => {
    if (options.sessionPolicy.customTools?.length) return verdict(options);
    if (++workers === 1) throw new TaskFailure('tool_error');
    assert.match(options.task.text, /副作用/); return { text: '已修复并继续' };
  } });
  assert.equal(workers, 2); assert.equal(box.goal.phase, 'verified');
});

test('turns with no actual work back off without a total round cap and remain manually stoppable', async () => {
  const box = fixture(); const waits = [];
  await assert.rejects(runPiGoal(box.options, box.goal, box.update, { run: async () => ({ text: '只有说明，没有实际检查' }),
    delay: async (ms, signal) => { waits.push(ms); if (ms === 60000 || waits.length === 5) box.controller.abort(); signal.throwIfAborted(); },
  }), /abort/i);
  assert.deepEqual(waits, [1000, 1000, 60000]);
  assert.equal(box.goal.phase, 'waiting'); assert.notEqual(box.goal.phase, 'verified');
});
