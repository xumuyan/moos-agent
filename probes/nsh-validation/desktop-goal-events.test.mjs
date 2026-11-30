import test from 'node:test';
import assert from 'node:assert/strict';
import { goalPublicEvents } from './desktop-goal-events.mjs';

test('goal public text is split without loss or broken surrogate pairs beyond the wire chunk limit', () => {
  const text = '内容😀'.repeat(5000);
  const events = goalPublicEvents('text_delta', { delta: text, phase: 'working', round: 17 });
  assert.ok(events.length > 4);
  assert.equal(events.map(e => e.payload.delta).join(''), text);
  assert.ok(events.every(e => e.payload.delta.length <= 4096 && !e.payload.truncated));
  assert.ok(events.every(e => e.payload.phase === 'working' && e.payload.round === 17));
});

test('tool results keep a bounded real text preview, redact credentials, and exclude image payloads', () => {
  const key = 'local-fixture-secret';
  const events = goalPublicEvents('tool_end', { toolName: 'bash', toolCallId: 'call', isError: false,
    result: { content: [{ type: 'image', data: 'NEVER_IMAGE_BYTES' },
      { type: 'text', text: '真实命令输出\nBearer ' + key + '\napi_key=another-test-secret\n' + 'x'.repeat(9000) }] } }, key);
  assert.equal(events.length, 1);
  assert.match(events[0].payload.outputPreview, /真实命令输出/);
  assert.ok(events[0].payload.outputPreview.length <= 4096);
  assert.ok(!JSON.stringify(events).includes(key));
  assert.ok(!JSON.stringify(events).includes('another-test-secret'));
  assert.ok(!JSON.stringify(events).includes('NEVER_IMAGE_BYTES'));
});

test('goal commands retain multiline script content with credentials redacted', () => {
  const command = 'node -e "console.log(123)"\nprintf done\nexport API_KEY="local-secret"';
  const item = goalPublicEvents('tool_start', { toolName: 'bash', toolCallId: 'cmd', args: { command } })[0];
  assert.match(item.payload.commandPreview, /console\.log\(123\)/);
  assert.match(item.payload.commandPreview, /printf done/);
  assert.ok(!item.payload.commandPreview.includes('local-secret'));
});

test('malformed tool content remains a visible failed action rather than losing its public event', () => {
  const events = goalPublicEvents('tool_end', { toolName: 'bash', toolCallId: 'bad', isError: false,
    result: { isError: true, content: { message: 'not an array' } } });
  assert.equal(events.length, 1); assert.equal(events[0].payload.isError, true);
});

test('recovery notices persist a distinct Chinese status with safe original details', () => {
  const event = goalPublicEvents('goal_notice', { message: '模型服务网络连接失败。\nHTTP 503: temporary failure',
    errorCode: 'network', phase: 'recovering', round: 3 })[0];
  assert.equal(event.type, 'goal_notice'); assert.equal(event.payload.phase, 'recovering');
  assert.match(event.payload.message, /HTTP 503/);
});
