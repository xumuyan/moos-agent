const messages = Object.freeze({
  auth: '模型服务认证失败，请检查 API 密钥。',
  quota: '模型服务额度不足，请检查套餐或余额。',
  rate_limit: '模型服务限流，请稍后重试。',
  network: '模型服务网络连接失败，请检查地址和网络。',
  model_capability: '当前模型或端点不支持此任务所需能力。',
  context_limit: '上下文已满且自动压缩未能完成，请新建对话继续（历史保留不会丢失）。',
  tool_error: '本地工具执行失败，请查看任务轨迹。',
  team_budget: '团队任务达到设置的非缓存 Token 预算，已停止；已完成内容保留，可调整团队预算后重试。',
  team_request_budget: '团队任务达到设置的模型请求次数预算，已停止；已完成内容保留，可调整团队预算后重试。',
  verification_rejected: '团队独立验证未通过，详见成员验收明细。',
  verification_incomplete: '独立验证成员未提交验收结论，详见成员验收明细。',
  permission: '系统或项目权限不足，请按提示授权后重试。',
  cancelled: '任务已由用户停止。',
  timeout: '任务达到设置的运行时长上限，已停止。',
  runtime_exit: '本机任务运行时意外退出。',
  host_interrupted: '应用或任务宿主中断，任务未自动重放。',
  protocol: '模型服务返回了无法识别的响应。',
  internal: '任务因内部错误失败，请使用错误码排查。',
});

// Extract only the provider's message, never its complete response or headers.
export function providerErrorMessage(value, secrets = []) {
  if (typeof value !== 'string') return '';
  let text = value.slice(0, 8192);
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret) text = text.split(secret).join('[已隐藏]');
  }
  return text.replace(/Bearer\s+[^\s"'<>]+/gi, 'Bearer [已隐藏]')
    .replace(/\bsk-[a-zA-Z0-9_-]+/g, '[已隐藏]')
    .replace(/((?:api[_-]?key|authorization|token|password)\s*["']?\s*[:=]\s*)[^\s,;]+/gi, '$1[已隐藏]')
    .replace(/https?:\/\/[^\s]+/gi, '[服务地址已隐藏]')
    .replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 1000).trim();
}

export function taskErrorText(code, original = '') {
  const summary = messages[code] ?? messages.internal;
  if (!original) return summary;
  let explanation = '';
  if (/tokens per min|tokens per minute|\bTPM\b/i.test(original)) explanation = '本次请求触发了每分钟 Token 用量限制。';
  else if (/requests per min|requests per minute|\bRPM\b/i.test(original)) explanation = '本次请求触发了每分钟请求次数限制。';
  else if (/image.{0,40}(not support|unsupported|invalid)|does not support.{0,20}image/i.test(original)) explanation = '服务端不支持或无法识别本次图片输入。';
  else if (/too many requests|rate limit/i.test(original)) explanation = '请求频率或用量超过服务端限制。';
  return [summary, explanation, '服务端原文：' + original].filter(Boolean).join('\n');
}

export class TaskFailure extends Error {
  constructor(code, providerMessage = '') {
    if (!Object.hasOwn(messages, code)) throw new Error('Invalid task failure code');
    super(messages[code]);
    this.providerMessage = providerErrorMessage(providerMessage);
    this.name = 'TaskFailure';
    this.code = code;
  }
}

// These GLM account and model restrictions share HTTP 429 with rate limits.
const glmRejections = new Map([
  ...[1113, 1308, 1309, 1310, 1314, 1316, 1317, 1318, 1319, 1320, 1321].map(code => [String(code), 'quota']),
  ['1311', 'model_capability'],
  ['1315', 'auth'],
]);

export function glmRejection(service, status, error) {
  if (service !== 'glm' || status !== 429) return undefined;
  const code = error?.code;
  if (typeof code === 'string' || Number.isSafeInteger(code)) return glmRejections.get(String(code));
}

export function classifyTaskError(error) {
  if (error instanceof TaskFailure) return { code: error.code, message: taskErrorText(error.code, error.providerMessage) };
  const text = String(error?.message ?? error).toLowerCase();
  let code = 'internal';
  if (/insufficient[_ -]?quota|quota exceeded|余额|额度/.test(text)) code = 'quota';
  else if (/\b401\b|\b403\b|invalid[_ -]?(api[_ -]?)?key|unauthori[sz]ed|authentication|authorization|bearer/.test(text)) code = 'auth';
  else if (/\b429\b|rate[_ -]?limit|too many requests/.test(text)) code = 'rate_limit';
  else if (/stream ended before|stream terminated|incomplete stream|response stream (ended|closed)|empty stream response/.test(text)) code = 'network';
  else if (/context.{0,24}(limit|length|window)|maximum context|too many tokens|context[- ]?overflow|compact(?:ion)?[- ]?and[- ]?retry recovery failed|truncated response recovery failed/.test(text)
    || /上下文.{0,12}(超限|溢出|已满|过长)/.test(text)) code = 'context_limit';
  else if (/unsupported|not support|capabilit|model not found|endpoint/.test(text)) code = 'model_capability';
  else if (/permission|not permitted|access denied|operation not allowed/.test(text)) code = 'permission';
  else if (/tool.{0,24}(fail|error)|command failed|exit code/.test(text)) code = 'tool_error';
  else if (/timed? ?out|timeout|deadline/.test(text)) code = 'timeout';
  else if (/econn|enotfound|fetch failed|network|socket|connection/.test(text)) code = 'network';
  else if (/runtime|process.{0,16}(exit|closed)|host disconnected/.test(text)) code = 'runtime_exit';
  else if (/protocol|invalid response|malformed|unexpected response/.test(text)) code = 'protocol';
  return { code, message: messages[code] };
}
