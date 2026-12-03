
const settingKey = sessionId => `desktop.team-goal.${sessionId}`;

export function readDesktopGoal(store, sessionId) {
  const value = store.getSetting(settingKey(sessionId));
  return value === undefined ? undefined : JSON.parse(value);
}

export function saveDesktopGoal(store, sessionId, goal) {
  store.setSetting(settingKey(sessionId), JSON.stringify(goal));
  return goal;
}

export function desktopGoalView(store, goal) {
  if (!goal) return undefined;
  const task = store.getTask(goal.taskId);
  const status = {
    queued: 'queued', running: 'running', succeeded: 'completed',
    cancelled: 'paused', interrupted: 'paused', failed: goal.phase === 'waiting' ? 'waiting' : 'blocked',
  }[task.status];
  const window = store.taskExecutionWindow(task.id);
  const start = Date.parse(window.start), end = Date.parse(window.end);
  const base = Number.isSafeInteger(goal.elapsedBaseMs) && goal.elapsedBaseMs >= 0 ? goal.elapsedBaseMs : 0;
  const running = status === 'running' && Number.isFinite(start);
  const elapsedMs = base + (!running && Number.isFinite(start) && Number.isFinite(end) ? Math.max(0, end - start) : 0);
  const timing = { elapsedMs, ...(running && { runningSince: start }),
    ...((goal.elapsedBaseMs === undefined || goal.timingPartial || window.partial || (status !== 'queued' && !Number.isFinite(start))) && { partial: true }) };
  return {
    id: goal.id, taskId: goal.taskId, projectId: task.projectId, sessionId: task.conversationId,
    objective: goal.objective, revision: goal.revision ?? 0, round: goal.round, status, phase: goal.phase,
    verifiedMembers: goal.verifiedMembers, members: goal.members, detailVersion: goal.detailVersion, toolPreviewLimited: goal.toolPreviewLimited === true, errorCode: goal.errorCode ?? task.errorCode,
    lastGap: goal.lastGap ?? null, checks: goal.checks ?? [], usage: goal.usage, timing,
  };
}

/** Compatibility entry point: existing persisted goals now use one PI execution session. */
export async function runDesktopTeamGoal(options, goal, update) {
  const { runPiGoal } = await import('../../packages/pi-runtime/goal-runtime.mjs');
  let version = goal.detailVersion ?? 0;
  const nextVersion = () => (version = Math.max(version, goal.detailVersion ?? 0) + 1);
  const members = new Map(), counters = new Map(), pendingFiles = new Map();
  const patch = change => {
    options.signal.throwIfAborted();
    const phase = change.phase ?? goal.phase;
    if (['working', 'checking'].includes(phase)) {
      const role = phase === 'checking' ? 'verifier' : 'implementer';
      const prior = members.get(role);
      if (!counters.has(role)) counters.set(role, { toolsSucceeded: 0, toolsFailed: 0, evidenceCount: 0 });
      members.set(role, { id: role, role, inputTokens: 0, outputTokens: 0,
        requests: 0, files: [], ...prior, state: 'running' });
    }
    if (change.phase === 'checking' && members.has('implementer')) {
      members.set('implementer', { ...members.get('implementer'), state: 'completed' });
    }
    if (change.phase === 'continuing' && members.has('verifier')) {
      members.set('verifier', { ...members.get('verifier'), state: 'blocked', outcome: { code: 'rejected', ...counters.get('verifier') } });
    }
    if (['waiting', 'recovering'].includes(change.phase)) {
      for (const [id, member] of members) if (member.state === 'running') members.set(id, { ...member, state: 'blocked' });
    }
    if (phase === 'verified') {
      for (const [id, member] of members) members.set(id, { ...member, state: 'completed',
        ...(id === 'verifier' && { outcome: { code: 'verified', ...counters.get(id) } }) });
    }
    Object.assign(goal, change);
    update({ ...change, members: [...members.values()], verifiedMembers: phase === 'verified' ? 1 : 0,
      detailVersion: nextVersion(), toolPreviewLimited: false });
  };
  return runPiGoal({ ...options, emit(type, payload) {
    const role = payload.phase === 'checking' ? 'verifier' : 'implementer';
    const stats = counters.get(role);
    if (type === 'tool_start' && ['write', 'edit'].includes(payload.toolName)) {
      const path = payload.args?.path;
      if (typeof path === 'string' && path.length <= 400 && !/[\x00-\x1f\x7f\\]/.test(path) &&
          !path.split('/').some(part => !part || part === '..') && pendingFiles.size < 80) pendingFiles.set(payload.toolCallId, path);
    }
    if (type === 'tool_end' && stats) {
      const failed = payload.isError !== false || payload.result?.isError;
      stats[failed ? 'toolsFailed' : 'toolsSucceeded']++;
      if (!failed && ['read', 'ls', 'grep', 'find', 'bash', 'bash_escalated'].includes(payload.toolName)) stats.evidenceCount++;
      const path = pendingFiles.get(payload.toolCallId); pendingFiles.delete(payload.toolCallId);
      const member = members.get(role);
      if (path && !failed && member && !member.files.includes(path) && member.files.length < 20) {
        members.set(role, { ...member, files: [...member.files, path] });
        update({ members: [...members.values()], detailVersion: nextVersion() });
      }
    }
    if (type === 'usage') {
      const role = payload.phase === 'checking' ? 'verifier' : 'implementer';
      const member = members.get(role);
      if (member) {
        members.set(role, { ...member, inputTokens: member.inputTokens + (payload.inputTokens ?? 0),
          outputTokens: member.outputTokens + (payload.outputTokens ?? 0), requests: member.requests + 1 });
        update({ members: [...members.values()], detailVersion: nextVersion() });
      }
    }
    options.emit(type, payload);
  } }, goal, patch);
}

export function clearDesktopGoal(store, sessionId) {
  const goal = readDesktopGoal(store, sessionId);
  if (!goal) return false;
  if (['queued', 'running'].includes(store.getTask(goal.taskId).status)) throw new Error('Goal is still active');
  store.setSetting(settingKey(sessionId), 'null');
  return true;
}
