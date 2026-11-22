import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { readDesktopUsage } from './desktop-usage.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'moos-usage-cny-'));
  const path = join(root, 'usage.sqlite');
  const db = new DatabaseSync(path);
  t.after(async () => { db.close(); await rm(root, { recursive: true, force: true }); });
  db.exec('CREATE TABLE events (type TEXT, payload TEXT, createdAt TEXT)');
  const insert = db.prepare('INSERT INTO events VALUES (?, ?, ?)');
  return {
    read: () => readDesktopUsage(path),
    add: (payload, date = '2026-11-22', type = 'usage') => insert.run(type, JSON.stringify(payload), date),
  };
}
const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, String(actual));
const usage = { model: 'gpt-6.2-sol', inputTokens: 1000, outputTokens: 100,
  cacheReadTokens: 200, cacheWriteTokens: 300, totalTokens: 1600 };

test('official CNY estimates use different rates for token buckets and switch tiers just above 272k', async t => {
  const { add, read } = await fixture(t);
  add(usage);
  add({ ...usage, inputTokens: 271500, totalTokens: 272100 });
  add({ ...usage, inputTokens: 271501, totalTokens: 272101 });
  const result = read();
  assert.equal(result.usdToCny, 6.7131);
  assert.equal(result.exchangeDate, '2026-11-20');
  assert.equal(result.totals.pricedRequests, 3);
  const eachInput = (input => input * 2 + 200 * .1 + 300 * 2.5);
  closeTo(result.totals.estimatedCny,
    (eachInput(1000) + 1000 + eachInput(271500) + 1000 + eachInput(271501) * 2 + 1500) * 6.7131 / 1_000_000);
});

test('unknown prices or incomplete counters count tokens without a fictitious estimate', async t => {
  const { add, read } = await fixture(t);
  assert.equal(read().totals.estimatedCny, null);
  add({ ...usage, cacheWriteTokens: null, totalTokens: 1300 });
  add({ ...usage, cacheReadTokens: null, cacheWriteTokens: null });
  add({ ...usage, model: 'glm-5' });
  add({ ...usage, model: 'gpt-5.6-sol' }, '2026-12-01');
  add({ ...usage, totalTokens: '1600' });
  add(usage, '2026-11-22', 'text_delta');
  const result = read();
  assert.equal(result.totals.requests, 4);
  assert.equal(result.totals.pricedRequests, 1);
  assert.equal(result.totals.totalTokens, 6100);
  assert.equal(result.totals.cacheWriteTokens, null);
  assert.equal(result.invalidRecords, 1);
  assert.equal(result.models.find(model => model.model === 'glm-5').estimatedCny, null);
  assert.equal(result.models.find(model => model.model === 'gpt-5.6-sol').estimatedCny, null);
  closeTo(result.totals.estimatedCny, 3020 * 6.7131 / 1_000_000);
});
