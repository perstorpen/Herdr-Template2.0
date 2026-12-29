'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { readUsage, lastReading, liveReading, askCodex, newestOf, keepAsking, usageBox, windowRow, cachedUsage } = require('./usage.js');
const { totalBox, line, top, divider, bottom, WIDTH } = require('./box.js');

const frame = { top, line, bottom };
// 2026-12-21 13:50 in Stockholm.
const NOW = Date.parse('2026-12-21T12:50:00Z');
const event = (limits, timestamp = '2026-12-21T12:45:07Z') => JSON.stringify({ timestamp, type: 'event_msg', payload: { type: 'token_count', rate_limits: limits } });
const limits = (five, week) => ({ limit_id: 'codex', primary: { used_percent: five, window_minutes: 300, resets_at: Date.parse('2026-12-21T17:35:52Z') / 1000 },
  secondary: { used_percent: week, window_minutes: 10080, resets_at: Date.parse('2026-12-27T16:18:03Z') / 1000 } });

function sessions(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-'));
  for (const [rel, text, mtime] of files) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
    if (mtime) fs.utimesSync(file, mtime / 1000, mtime / 1000);
  }
  return root;
}

test('the last reading in a log is the one used, and a cut first line is passed over', () => {
  const text = `ff": 1}\n${event(limits(10, 40))}\n{"type":"other"}\n${event(limits(86, 45))}\n`;
  const reading = lastReading(text);
  assert.equal(reading.five.used, 86);
  assert.equal(reading.week.used, 45);
  assert.equal(reading.five.resetsAt, Date.parse('2026-12-21T17:35:52Z'));
});

test('a reading for another limit than codex is not taken', () => {
  assert.equal(lastReading(event({ ...limits(50, 50), limit_id: 'other' })), null);
});

test('the newest log with a reading wins; a newer log without one is passed over', () => {
  const root = sessions([
    ['2026/12/20/rollout-a.jsonl', `${event(limits(20, 30))}\n`, NOW - 86400000],
    ['2026/12/21/rollout-b.jsonl', `${event(limits(86, 45))}\n`, NOW - 60000],
    ['2026/12/21/rollout-c.jsonl', '{"type":"session_meta"}\n', NOW],
  ]);
  assert.equal(readUsage(root).five.used, 86);
});

test('the newest reading wins by its own time, even when an older reading sits in a log written later', () => {
  const root = sessions([
    ['2026/12/21/rollout-a.jsonl', `${event(limits(50, 40), '2026-12-21T12:00:00Z')}\n{"type":"user_message"}\n`, NOW],
    ['2026/12/21/rollout-b.jsonl', `${event(limits(95, 45), '2026-12-21T13:00:00Z')}\n`, NOW - 60000],
  ]);
  assert.equal(readUsage(root).five.used, 95);
});

test('no sessions folder is no reading, and then no box', () => {
  assert.equal(readUsage(path.join(os.tmpdir(), 'no-such-codex-sessions')), null);
  assert.deepEqual(usageBox(null, frame, NOW), []);
});

test('the box says the per cent used and when each window resets, in Swedish time', () => {
  const rows = usageBox(lastReading(event(limits(86.4, 45))), frame, NOW);
  assert.equal(rows.length, 4);
  for (const row of rows) assert.equal([...row].length, WIDTH);
  assert.match(rows[0], /GPT-gräns · nollställs/);
  assert.match(rows[1], /│ 5 h\s+86 %\s+18:35\s+│/);
  assert.match(rows[2], /│ Vecka\s+45 %\s+sön 17:18\s+│/);
});

test('the per cent is rounded down, so 100 % shows only once the limit is reached', () => {
  assert.match(windowRow('5 h', { used: 99.6, resetsAt: NOW + 1e6 }, NOW), / 99 %/);
  assert.match(windowRow('5 h', { used: 100, resetsAt: NOW + 1e6 }, NOW), /100 %/);
});

test('a window whose reset has passed shows 0 % and a new period', () => {
  const win = { used: 95, resetsAt: NOW - 1000 };
  assert.match(windowRow('5 h', win, NOW), /0 %\s+ny period/);
  assert.match(windowRow('Vecka', null, NOW), /okänt/);
});

test('the limit is the last 4 rows of the box on top', () => {
  const rows = totalBox(null, usageBox(lastReading(event(limits(86, 45))), { ...frame, top: divider }, NOW));
  assert.equal(rows.length, 6);
  assert.match(rows[2], /^├─ GPT-gräns · nollställs ─+┤$/);
  assert.match(rows[5], /^╰─+╯$/);
});

test('the logs are read again only after 30 seconds', () => {
  let reads = 0;
  const read = () => { reads += 1; return null; };
  cachedUsage(1e12, read); cachedUsage(1e12 + 1000, read);
  assert.equal(reads, 1);
  cachedUsage(1e12 + 31000, read);
  assert.equal(reads, 2);
});

// What Codex answers when the logs here still say 42 % and 7 %: the rest was used on another computer.
const ANSWER = { ordinaryUsageAllowed: false, rateLimits: { limitId: 'codex', primary: { usedPercent: 100, windowDurationMins: 300, resetsAt: 1798459371 },
  secondary: { usedPercent: 16, windowDurationMins: 10080, resetsAt: 1799046171 } } };
const LATER = Date.parse('2026-12-28T11:51:00Z');
const logged = (at = '2026-12-28T07:27:50Z') => ({ five: { used: 42, resetsAt: 1798459371000 }, week: { used: 7, resetsAt: 1799046171000 }, at: Date.parse(at) });

test('Codex\'s own answer goes before an older log on this computer', () => {
  const rows = usageBox(newestOf(liveReading(ANSWER, LATER), logged()), frame, LATER);
  assert.match(rows[0], /GPT-gräns · nollställs/);
  assert.match(rows[1], /│ 5 h\s+100 %\s+13:02\s+│/);
  assert.match(rows[2], /│ Vecka\s+16 %\s+mån 08:02\s+│/);
  assert.equal(newestOf(null, logged()).five.used, 42);
  assert.equal(newestOf(null, null), null);
});

test('an old reading says when it is from', () => {
  const rows = usageBox(logged(), frame, LATER);
  assert.match(rows[0], /GPT-gräns · 08:27/);
  assert.equal([...rows[0]].length, WIDTH);
});

test('a window that has not begun has no reset, and an answer without limits is no reading', () => {
  const one = liveReading({ rateLimits: { limitId: 'codex', primary: { usedPercent: 0, resetsAt: null }, secondary: null } }, LATER);
  assert.match(windowRow('5 h', one.five, LATER), /0 %\s+ny period/);
  assert.equal(liveReading({ rateLimits: { limitId: 'premium', primary: null, secondary: null } }), null);
  assert.equal(liveReading(undefined), null);
});

test('Codex is asked over its own protocol; one that fails, is silent or is missing gives no reading', async () => {
  const fake = body => ({ command: process.execPath, args: ['-e', body], timeout: 5000 });
  const answers = `require('readline').createInterface({ input: process.stdin }).on('line', l => { const m = JSON.parse(l);
    if (m.method === 'initialize') console.log(JSON.stringify({ id: m.id, result: {} }));
    if (m.method === 'account/rateLimits/read') console.log(JSON.stringify({ id: m.id, result: ${JSON.stringify(ANSWER)} })); });`;
  assert.equal((await askCodex(fake(answers))).five.used, 100);
  assert.equal(await askCodex(fake('process.exit(1)')), null);
  assert.equal(await askCodex({ ...fake('setInterval(() => {}, 1000)'), timeout: 200 }), null);
  assert.equal(await askCodex({ command: '/no/such/codex' }), null);
});

test('Codex is asked once a minute, and what it answers is what the box gets', async () => {
  let asks = 0;
  const ask = () => { asks += 1; return Promise.resolve(liveReading(ANSWER, LATER)); };
  await keepAsking(LATER, ask);
  assert.equal(keepAsking(LATER + 30000, ask), null);
  assert.equal(asks, 1);
  assert.equal(cachedUsage(2e12, () => logged()).five.used, 100);
  await keepAsking(LATER + 61000, () => Promise.reject(new Error('no network')));
  assert.equal(cachedUsage(2e12 + 60000, () => logged()).five.used, 100);
});
