'use strict';
// The GPT limit box under the agent box: how much of the ChatGPT account's 5-hour and weekly Codex limits is used, and when
// each resets. Codex writes the account's limits into its own session logs (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl) with
// every answer, as `rate_limits` in a token_count event: `primary` is the 5-hour window, `secondary` the week, each with `used_percent` and `resets_at` (Unix seconds).
// The newest log that has one is the account as it is now, since only Codex's own use moves it.
const fs = require('fs');
const os = require('os');
const path = require('path');

const SESSIONS = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions');
const DAYS = 7;                 // a session started up to a week ago may still be the one writing
const FILES = 5;                // the newest logs looked through for a reading
const TAIL = 512 * 1024;        // the end of a log, where its newest reading is
const EVERY_MS = 30 * 1000;     // read again at most this often; the box itself is drawn every two seconds

const subdirs = dir => {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && /^\d+$/.test(e.name)).map(e => e.name).sort(); }
  catch { return []; }
};

// The newest day folders, newest first: YYYY/MM/DD sorts as text.
function dayDirs(root) {
  const days = [];
  for (const year of subdirs(root).reverse()) {
    for (const month of subdirs(path.join(root, year)).reverse()) {
      for (const day of subdirs(path.join(root, year, month)).reverse()) {
        days.push(path.join(root, year, month, day));
        if (days.length >= DAYS) return days;
      }
    }
  }
  return days;
}

function tail(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const length = Math.min(size, TAIL);
    const buffer = Buffer.alloc(length);
    fs.readSync(fd, buffer, 0, length, size - length);
    return buffer.toString('utf8');
  } finally { fs.closeSync(fd); }
}

const windowOf = value => value && Number.isFinite(value.used_percent) && Number.isFinite(value.resets_at)
  ? { used: value.used_percent, resetsAt: value.resets_at * 1000 } : null;

// The last reading in a log's text, or null.
function lastReading(text) {
  const lines = text.split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].includes('"rate_limits"')) continue;
    let event;
    try { event = JSON.parse(lines[i]); } catch { continue; }   // the first line of a tail may be cut
    const limits = event?.payload?.rate_limits;
    if (!limits || (limits.limit_id && limits.limit_id !== 'codex')) continue;
    const five = windowOf(limits.primary);
    const week = windowOf(limits.secondary);
    if (five || week) return { five, week, at: Date.parse(event.timestamp) || null };
  }
  return null;
}

// The account's limits as the newest reading in Codex's logs says, or null when there is none.
function readUsage(root = SESSIONS) {
  const files = [];
  for (const dir of dayDirs(root)) {
    let names = [];
    try { names = fs.readdirSync(dir).filter(name => name.endsWith('.jsonl')); } catch { continue; }
    for (const name of names) {
      const file = path.join(dir, name);
      try { files.push({ file, at: fs.statSync(file).mtimeMs }); } catch { /* gone meanwhile */ }
    }
  }
  files.sort((a, b) => b.at - a.at);
  // A log may be written after its last reading (a typed message waiting for its answer), so the newest reading among the
  // newest logs wins, by its own time, not the log's.
  let newest = null;
  for (const { file } of files.slice(0, FILES)) {
    try {
      const reading = lastReading(tail(file));
      if (reading && (!newest || (reading.at ?? 0) > (newest.at ?? 0))) newest = reading;
    } catch { /* passed over */ }
  }
  return newest;
}

let cache = null;
function cachedUsage(now = Date.now(), read = readUsage) {
  if (!cache || now - cache.at >= EVERY_MS) cache = { at: now, usage: (() => { try { return read(); } catch { return null; } })() };
  return cache.usage;
}

const ZONE = 'Europe/Stockholm';
const dayKey = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: ZONE });
const clock = ms => new Date(ms).toLocaleTimeString('sv-SE', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' });
const weekday = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: ZONE, weekday: 'short' }).replace('.', '');

// When a window resets: the time today, else the weekday and the time (a week's reset is never more than 7 days off).
function resetText(ms, now) {
  return dayKey(ms) === dayKey(now) ? clock(ms) : `${weekday(ms)} ${clock(ms)}`;
}

// One window's row: name, per cent used (rounded down, so 100 % only once it is reached), when it resets. A window whose reset has passed has started over at 0 %, and its
// next reset is not known until Codex is used again.
function windowRow(name, win, now) {
  if (!win) return `${name.padEnd(6)} okänt`;
  if (now >= win.resetsAt) return `${name.padEnd(6)}${'0 %'.padStart(5)}   ny period`;
  return `${name.padEnd(6)}${`${Math.floor(win.used)} %`.padStart(5)}   ${resetText(win.resetsAt, now)}`;
}

// The box's rows, drawn with the agent box's own frame; none when there is no reading at all.
function usageBox(usage, frame, now = Date.now()) {
  if (!usage) return [];
  return [frame.top('GPT-gräns · nollställs'), frame.line(windowRow('5 h', usage.five, now)),
    frame.line(windowRow('Vecka', usage.week, now)), frame.bottom()];
}

module.exports = { readUsage, cachedUsage, lastReading, usageBox, windowRow, resetText, SESSIONS };
