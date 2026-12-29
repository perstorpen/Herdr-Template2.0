'use strict';
// The GPT limit in the box on top: how much of the ChatGPT account's 5-hour and weekly Codex limits is used, and when each
// resets. The account's limits are asked for from
// Codex itself (`codex app-server`, account/rateLimits/read: under a second, and it uses nothing of the limit), so what the
// account uses anywhere counts. Codex's logs on this computer know only its own use; they are read for when Codex cannot be asked. It writes the limits into
// its own session logs (~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl) with every answer, as `rate_limits` in a token_count
// event: `primary` is the 5-hour window, `secondary` the week, each with `used_percent` and `resets_at` (Unix seconds).
// The newest reading of the two wins, and one older than OLD_MS says when it is from.
//   node usage.js ask     ask Codex once and print the reading as JSON
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SESSIONS = path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions');
const LOGIN = path.join(path.dirname(SESSIONS), 'auth.json');   // there once the user has logged in
const DAYS = 7;                 // a session started up to a week ago may still be the one writing
const FILES = 5;                // the newest logs looked through for a reading
const TAIL = 512 * 1024;        // the end of a log, where its newest reading is
const EVERY_MS = 30 * 1000;     // read again at most this often; the box itself is drawn every two seconds
const ASK_EVERY_MS = 60 * 1000; // Codex is asked this often
const ASK_TIMEOUT_MS = 15 * 1000;
const OLD_MS = 10 * 60 * 1000;  // an older reading may be wrong by now, which the box says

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

// Codex's own answer to account/rateLimits/read as a reading, or null. A window that has not begun has no reset yet.
function liveReading(result, at = Date.now()) {
  const limits = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits;
  if (!limits || (limits.limitId && limits.limitId !== 'codex')) return null;
  const live = value => value && Number.isFinite(value.usedPercent)
    ? { used: value.usedPercent, resetsAt: Number.isFinite(value.resetsAt) ? value.resetsAt * 1000 : null } : null;
  const five = live(limits.primary);
  const week = live(limits.secondary);
  return five || week ? { five, week, at } : null;
}

// Asks Codex for the account's limits as they are now. Resolves to a reading, or null when it cannot be asked (no Codex, not
// logged in, no network); never rejects.
function askCodex({ command = 'codex', args = ['app-server'], timeout = ASK_TIMEOUT_MS } = {}) {
  if (command === 'codex' && !fs.existsSync(LOGIN)) return Promise.resolve(null);
  return new Promise(resolve => {
    const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'] });
    const done = reading => { clearTimeout(timer); child.kill(); resolve(reading); };
    const timer = setTimeout(() => { child.kill('SIGKILL'); done(null); }, timeout);
    const send = message => child.stdin.write(`${JSON.stringify(message)}\n`);
    let text = '';
    child.on('error', () => done(null));
    child.on('exit', () => done(null));
    child.stdin.on('error', () => { /* it ended: 'exit' answers */ });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', part => {
      const lines = (text + part).split('\n');
      text = lines.pop();
      for (const one of lines) {
        let message;
        try { message = JSON.parse(one); } catch { continue; }
        if (message.id === 1) {
          if (message.error) return done(null);
          send({ method: 'initialized' });
          send({ id: 2, method: 'account/rateLimits/read' });
        } else if (message.id === 2) return done(liveReading(message.result));
      }
    });
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'agentbox', version: '1.0.0' } } });
  });
}

const newestOf = (a, b) => (!a || !b ? a ?? b ?? null : (b.at ?? 0) > (a.at ?? 0) ? b : a);

// The limits as they are now, for a command that waits for the answer (codex-agent, before it gives Astra work).
function usageNow() {
  let live = null;
  try { live = JSON.parse(spawnSync(process.execPath, [__filename, 'ask'], { encoding: 'utf8', timeout: ASK_TIMEOUT_MS + 5000 }).stdout); } catch { /* the logs */ }
  let logged = null;
  try { logged = readUsage(); } catch { /* none */ }
  return newestOf(live, logged);
}

let live = null;                // what Codex last answered
let asked = null;               // when it was last asked
function keepAsking(now = Date.now(), ask = askCodex) {
  if (asked !== null && now - asked < ASK_EVERY_MS) return null;
  asked = now;
  return ask().then(reading => { if (reading) live = reading; }, () => { /* the reading before it stays */ });
}

let cache = null;
function cachedUsage(now = Date.now(), read = readUsage) {
  if (!cache || now - cache.at >= EVERY_MS) cache = { at: now, usage: (() => { try { return read(); } catch { return null; } })() };
  return newestOf(live, cache.usage);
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
  if (win.resetsAt === null ? !win.used : now >= win.resetsAt) return `${name.padEnd(6)}${'0 %'.padStart(5)}   ny period`;
  return `${name.padEnd(6)}${`${Math.floor(win.used)} %`.padStart(5)}   ${win.resetsAt === null ? 'okänt' : resetText(win.resetsAt, now)}`;
}

// The box's rows, drawn with the agent box's own frame; none when there is no reading at all. Its title says when an old
// reading is from.
function usageBox(usage, frame, now = Date.now()) {
  if (!usage) return [];
  const old = usage.at && now - usage.at > OLD_MS;
  return [frame.top(old ? `GPT-gräns · ${resetText(usage.at, now)}` : 'GPT-gräns · nollställs'), frame.line(windowRow('5 h', usage.five, now)),
    frame.line(windowRow('Vecka', usage.week, now)), frame.bottom()];
}

if (require.main === module) {
  if (process.argv[2] === 'ask') askCodex().then(reading => console.log(JSON.stringify(reading)));
  else { console.error('Användning: usage.js ask'); process.exitCode = 1; }
}

module.exports = { readUsage, liveReading, askCodex, newestOf, usageNow, keepAsking, cachedUsage, lastReading, usageBox, windowRow, resetText, SESSIONS };
