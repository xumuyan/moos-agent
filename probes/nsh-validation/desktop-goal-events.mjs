const phases = new Set(['working', 'checking', 'continuing', 'verified', 'recovering', 'waiting', 'planning']);
function preview(value, apiKey) {
  let text = typeof value === 'string' ? value : '';
  if (apiKey) text = text.split(apiKey).join('[已隐藏密钥]');
  return text.replace(/Bearer\s+[^\s"']+/gi, 'Bearer [已隐藏密钥]')
    .replace(/(["']?(?:api[_ -]?key|authorization|password|access[_ -]?token)["']?\s*[:=]\s*)["']?[^\s"',;]+["']?/gi, '$1[已隐藏]')
    .replace(/\b(?:sk-[\w-]{8,}|gh[pousr]_[\w]{8,}|github_pat_[\w]{8,})\b/g, '[已隐藏密钥]')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').slice(0, 4096);
}

/** Persist only the bounded public representation, never image bytes or raw provider payloads. */
export function goalPublicEvents(type, payload, apiKey) {
  const meta = { ...(phases.has(payload?.phase) && { phase: payload.phase }),
    ...(Number.isSafeInteger(payload?.round) && payload.round >= 0 && { round: payload.round }) };
  if (type === 'goal_notice' && typeof payload?.message === 'string') return [{ type, payload: { ...meta,
    message: preview(payload.message, apiKey), errorCode: typeof payload.errorCode === 'string' ? payload.errorCode.slice(0, 80) : 'internal' } }];
  if (type === 'task_state') return [{ type, payload: { status: payload.status, errorCode: payload.errorCode ?? null } }];
  if (type === 'text_delta' && typeof payload?.delta === 'string') {
    const events = [];
    for (let offset = 0; offset < payload.delta.length;) {
      let end = Math.min(offset + 4096, payload.delta.length);
      if (end < payload.delta.length && /[\uD800-\uDBFF]/.test(payload.delta[end - 1])) end--;
      events.push({ type, payload: { ...meta, delta: payload.delta.slice(offset, end), truncated: false } });
      offset = end;
    }
    return events;
  }
  if (!['tool_start', 'tool_end'].includes(type)) return [];
  const output = type === 'tool_end' ? preview((Array.isArray(payload.result?.content) ? payload.result.content : [])
    .filter(part => part?.type === 'text' && typeof part.text === 'string').slice(0, 4).map(part => part.text.slice(0, 4096)).join('\n'), apiKey) : undefined;
  const command = type === 'tool_start' && payload.toolName === 'bash' ? preview(payload.args?.command, apiKey) : type === 'tool_start' ? preview(payload.args?.path ?? payload.args?.pattern ?? payload.args?.query ?? payload.args?.app ?? payload.args?.bundleId, apiKey) : undefined;
  return [{ type, payload: { ...meta, toolCallId: String(payload.toolCallId ?? '').slice(0, 200),
    toolName: ['read', 'write', 'edit', 'bash', 'grep', 'find', 'ls', 'generate_image', 'goal_verdict'].includes(payload.toolName)
      || /^desktop_[a-z]+$/.test(payload.toolName) ? payload.toolName : 'other',
    ...(type === 'tool_end' && { isError: payload.isError === true || payload.result?.isError === true, ...(output && { outputPreview: output }) }),
    ...(command && { commandPreview: command }),
  } }];
}
