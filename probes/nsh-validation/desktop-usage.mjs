import { DatabaseSync } from 'node:sqlite';

const rateDate = '2026-11-22';
const exchangeDate = '2026-11-20';
const usdToCny = 6.7131;
// OpenAI Standard USD / million tokens, with 30-minute cache writes.
// https://developers.openai.com/api/docs/pricing and the individual model pages.
const textRates = new Map([
  ['gpt-6.2-astra', { input: 8, read: .4, write: 10, output: 40 }],
  ['gpt-6.2-sol', { input: 2, read: .1, write: 2.5, output: 10 }],
  ['gpt-6.1-sol', { input: 2, read: .1, write: 2.5, output: 10 }],
  ['gpt-6.1-terra', { input: 1, read: .05, write: 1.25, output: 5 }],
  ['gpt-6-astra', { input: 10, read: 1, write: 12.5, output: 50 }],
  ['gpt-6-sol', { input: 2, read: .2, write: 2.5, output: 10 }],
  ['gpt-6-luna', { input: .1, read: .01, write: .125, output: .5 }],
  ['gpt-5.6-sol', { input: 4, read: .4, write: 5, output: 20, lastDay: '2026-11-30' }],
]);
const count = value => Number.isSafeInteger(value) && value >= 0;

function estimate(row, rates) {
  if (!rates || (rates.lastDay && row.createdAt.slice(0, 10) > rates.lastDay) ||
      row.cacheReadTokens === null || row.cacheWriteTokens === null) return null;
  const input = row.inputTokens + row.cacheReadTokens + row.cacheWriteTokens;
  if (input + row.outputTokens !== row.totalTokens) return null;
  const long = input > 272_000;
  const inputCost = row.inputTokens * rates.input + row.cacheReadTokens * rates.read + row.cacheWriteTokens * rates.write;
  return (inputCost * (long ? 2 : 1) + row.outputTokens * rates.output * (long ? 1.5 : 1)) * usdToCny / 1_000_000;
}

const empty = () => ({
  requests: 0, pricedRequests: 0, totalTokens: 0, inputTokens: 0, outputTokens: 0,
  cacheReadTokens: 0, cacheWriteTokens: 0, estimatedCny: null,
});
function add(target, row, priced) {
  target.requests++;
  target.totalTokens += row.totalTokens;
  target.inputTokens += row.inputTokens;
  target.outputTokens += row.outputTokens;
  for (const key of ['cacheReadTokens', 'cacheWriteTokens']) {
    target[key] = target[key] === null || row[key] === null ? null : target[key] + row[key];
  }
  if (priced !== null) {
    target.pricedRequests++;
    target.estimatedCny = (target.estimatedCny ?? 0) + priced;
  }
}

export function readDesktopUsage(dbPath) {
  // Read the same persisted response events as the previous desktop client.
  // A second collection would duplicate records and lose pre-upgrade history.
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const totals = empty(), groups = new Map();
    let invalidRecords = 0;
    const rows = db.prepare(`
      SELECT createdAt,
        json_extract(payload, '$.model') AS model,
        json_extract(payload, '$.inputTokens') AS inputTokens,
        json_extract(payload, '$.outputTokens') AS outputTokens,
        json_extract(payload, '$.cacheReadTokens') AS cacheReadTokens,
        json_extract(payload, '$.cacheWriteTokens') AS cacheWriteTokens,
        json_extract(payload, '$.totalTokens') AS totalTokens
      FROM events WHERE type = 'usage'
    `).iterate();
    for (const row of rows) {
      if (![row.inputTokens, row.outputTokens, row.totalTokens].every(count) ||
          ![row.cacheReadTokens, row.cacheWriteTokens].every(value => value === null || count(value))) {
        invalidRecords++;
        continue;
      }
      // PI reports the sum of its disjoint token buckets. A zero remainder
      // proves the absent buckets are zero; otherwise leave them unknown.
      if (row.totalTokens === row.inputTokens + row.outputTokens + (row.cacheReadTokens ?? 0) + (row.cacheWriteTokens ?? 0)) {
        row.cacheReadTokens ??= 0;
        row.cacheWriteTokens ??= 0;
      }
      const model = typeof row.model === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,119}$/.test(row.model)
        ? row.model : null;
      const rates = textRates.get(model === 'gpt-5.6' ? 'gpt-5.6-sol' : model);
      const priced = estimate(row, rates);
      add(totals, row, priced);
      // Keep the response bounded even if years of local records contain many
      // custom labels. Their tokens and costs still count in the totals.
      const key = groups.has(model) || groups.size < 64 ? model : null;
      if (!groups.has(key)) groups.set(key, { model: key, ...empty() });
      add(groups.get(key), row, priced);
    }
    if (!totals.requests) totals.cacheReadTokens = totals.cacheWriteTokens = null;
    return {
      totals, invalidRecords, rateDate, exchangeDate, usdToCny,
      models: [...groups.values()].sort((a, b) => b.totalTokens - a.totalTokens),
    };
  } finally { db.close(); }
}
