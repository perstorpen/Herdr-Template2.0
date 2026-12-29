#!/usr/bin/env node
'use strict';
// A colour per project: herdr turns to the colour of the space in view, so you see at once which project you are in. herdr has
// one theme for all its spaces, so this program (one per herdr session, started by lib/background.sh) listens for the space
// in focus and has herdr read a recoloured config when it changes. Blue, the config's own, is every space's until a colour is
// chosen (theme/colours.js). In a colour the backgrounds are a very dark grey, and the colour is in the lines, marks and text.
//
// config.toml itself stays the blue one: the recoloured text lies there only for the moment herdr reads it (HOLD_MS), and the
// real file is kept beside it as config.toml.theme-base. One left behind by a crash is put back at the next start.
//
// The panes' background is the outer terminal's (Windows Terminal), which herdr cannot set: the colour is sent to the
// terminal each herdr window runs in (OSC 11), and taken back (OSC 111) in the blue spaces.
//   node theme.js run --session <name>
//   node theme.js recover                put the file back, before install.sh replaces it
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { HUES, hueOf } = require('./colours.js');

const sessionArg = (argv = process.argv) => {
  const at = argv.indexOf('--session');
  return at > 0 && argv[at + 1] ? argv[at + 1] : null;
};
const SESSION = sessionArg();
const HERDR_DIR = path.join(os.homedir(), '.config', 'herdr');
const CONFIG = path.join(HERDR_DIR, 'config.toml');
const SOCKET = SESSION ? path.join(HERDR_DIR, 'sessions', SESSION, 'herdr.sock') : path.join(HERDR_DIR, 'herdr.sock');
const TERMINAL_BACKGROUND = '#0b1424';   // lib/set-terminal-font.js gives the Ubuntu profile this one
const RED = '#ff786b';                   // an agent that waits on you
const GREEN = '#46c37b';                 // an agent that is done
const YELLOW = '#ffd23f';
const BLUE = '#5b9cff';
// The theme's backgrounds. Not surface_dim: herdr draws the line beside the side panel with it.
const BACKGROUNDS = new Set(['sidebar_bg', 'panel_bg', 'active_row_bg', 'selection_bg', 'surface0', 'surface1']);
const GREY_LIGHTNESS = 0.7;              // of the blue one's: grey looks lighter than navy
const HOLD_MS = 300;                     // each window reads the file itself, just after the server: 20 ms was enough
const RETRY_MS = 3000;
const WINDOWS_MS = 3000;
const LOCK_STALE_MS = 10 * 1000;
const GONE_MS = 10 * 60 * 1000;          // a session that has not answered this long is gone, and this ends

function toHsl(hex) {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

function toHex([h, s, l]) {
  const part = n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

// A blue tone in the hue asked for, as light and as strong as it was; any other colour is left. What an agent's state is said
// with gives way where the theme has that colour itself: waiting is yellow in a red theme, done is blue in a green one.
function recolour(hex, hue) {
  const [h, s, l] = toHsl(hex);
  if (h >= 185 && h <= 250) return toHex([hue, s, l]);
  if (hex.toLowerCase() === RED && (hue < 20 || hue > 340)) return YELLOW;
  if (hex.toLowerCase() === GREEN && hue > 110 && hue < 180) return BLUE;
  return hex;
}

// A background as very dark grey; the steps between them stay.
const greyed = hex => toHex([0, 0, toHsl(hex)[2] * GREY_LIGHTNESS]);

const recolourConfig = (text, hue) => text.split('\n').map(line => {
  if (/^\s*#/.test(line)) return line;
  const isBackground = BACKGROUNDS.has(line.match(/^\s*(\w+)\s*=/)?.[1]);
  return line.replace(/"(#[0-9a-fA-F]{6})"/g, (_, hex) => `"${isBackground ? greyed(hex) : recolour(hex, hue)}"`);
}).join('\n');

// ---- herdr ----

// One request on a connection of its own, as herdr's own command line does.
function request(method, params = {}, socket = SOCKET) {
  return new Promise((resolve, reject) => {
    const connection = net.connect(socket);
    let text = '';
    connection.setTimeout(5000, () => connection.destroy(new Error(`${method}: inget svar`)));
    connection.on('connect', () => connection.write(`${JSON.stringify({ id: 'theme', method, params })}\n`));
    connection.on('data', data => {
      text += data;
      if (!text.includes('\n')) return;
      connection.end();
      try {
        const answer = JSON.parse(text.slice(0, text.indexOf('\n')));
        if (answer.error) reject(new Error(`${method}: ${answer.error.message}`)); else resolve(answer.result);
      } catch (error) { reject(error); }
    });
    connection.on('error', reject);
    connection.on('close', () => reject(new Error(`${method}: herdr stängde`)));
  });
}

// herdr's config is one file for every session, so only one of these programs changes it at a time.
async function withLock(config, work) {
  const lock = `${config}.theme-lock`;
  for (;;) {
    try { fs.mkdirSync(lock); break; } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const since = fs.statSync(lock, { throwIfNoEntry: false })?.mtimeMs;
      if (since && Date.now() - since > LOCK_STALE_MS) fs.rmSync(lock, { recursive: true, force: true });
      else await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
  try { return await work(); } finally { fs.rmSync(lock, { recursive: true, force: true }); }
}

// Puts a config left beside itself by a crash back in place, unless someone has changed the file since: then theirs is newer.
function recover(config = CONFIG) {
  const base = `${config}.theme-base`;
  if (!fs.existsSync(base)) return false;
  const kept = fs.readFileSync(base, 'utf8');
  let now = null;
  try { now = fs.readFileSync(config, 'utf8'); } catch { /* gone: the kept one is all there is */ }
  if (now === null || Object.values(HUES).some(hue => hue !== null && recolourConfig(kept, hue) === now)) fs.renameSync(base, config);
  fs.rmSync(base, { force: true });
  return true;
}

// Has herdr read the config in `hue`, or as it is (null). The real file is back whatever herdr answers.
const reloadIn = (hue, { config = CONFIG, ...how } = {}) => withLock(config, () => reloadLocked(hue, config, how));
async function reloadLocked(hue, config, { reload = () => request('server.reload_config'), hold = HOLD_MS } = {}) {
  recover(config);
  if (hue === null) return reload();
  const base = `${config}.theme-base`;
  const text = recolourConfig(fs.readFileSync(config, 'utf8'), hue);
  const next = `${config}.theme-new`;
  fs.writeFileSync(next, text);
  fs.linkSync(config, base);
  fs.renameSync(next, config);
  try {
    const answer = await reload();
    await new Promise(resolve => setTimeout(resolve, hold));
    return answer;
  } finally {
    recover(config);
  }
}

// ---- The windows herdr is shown in ----

// The terminal of each window that shows this session: { pid: '/dev/pts/N' }. A window is started as `herdr --session <name>`
// and nothing more (a command or the server has more arguments); one with another home folder is not ours.
function windows(proc = '/proc', session = SESSION) {
  const found = {};
  for (const pid of fs.readdirSync(proc).filter(name => /^\d+$/.test(name))) {
    try {
      if (fs.readFileSync(path.join(proc, pid, 'comm'), 'utf8').trim() !== 'herdr') continue;
      const given = fs.readFileSync(path.join(proc, pid, 'cmdline'), 'utf8').split('\0').filter(Boolean).slice(1).join(' ');
      if (given !== (session ? `--session ${session}` : '')) continue;
      if (!fs.readFileSync(path.join(proc, pid, 'environ'), 'utf8').split('\0').includes(`HOME=${os.homedir()}`)) continue;
      const terminal = fs.readlinkSync(path.join(proc, pid, 'fd', '1'));
      if (terminal.startsWith('/dev/pts/')) found[pid] = terminal;
    } catch { /* gone, or another user's */ }
  }
  return found;
}

const backgroundCode = hue => (hue === null ? '\x1b]111\x1b\\' : `\x1b]11;${greyed(TERMINAL_BACKGROUND)}\x1b\\`);

function paint(terminals, hue) {
  for (const terminal of terminals) {
    try {
      const fd = fs.openSync(terminal, fs.constants.O_WRONLY | fs.constants.O_NOCTTY | fs.constants.O_NONBLOCK);
      try { fs.writeSync(fd, backgroundCode(hue)); } finally { fs.closeSync(fd); }
    } catch { /* the window has closed */ }
  }
}

// ---- The loop ----

function run() {
  let label;               // the space in focus
  let wanted = null;       // its hue
  let shown;               // the hue herdr has now; undefined is not known
  let busy = false;
  let known = {};          // the windows that have those colours
  let answered = Date.now();
  let connected = false;

  const labelOf = async id => (await request('workspace.list')).workspaces.find(one => (id ? one.workspace_id === id : one.focused))?.label;

  // Quick switches back and forth end in the last one.
  const apply = async () => {
    if (busy) return;
    busy = true;
    try {
      while (shown !== wanted) {
        const hue = wanted;
        await reloadIn(hue);
        shown = hue;
        // After herdr has drawn itself anew, so the code does not land inside its own output.
        await new Promise(resolve => setTimeout(resolve, 150));
        known = windows();
        paint(Object.values(known), hue);
      }
    } catch (error) {
      console.error(error.message);
    } finally { busy = false; }
  };

  const connect = () => {
    const connection = net.connect(SOCKET);
    let text = '';
    const focus = async id => {
      try { label = await labelOf(id); wanted = hueOf(label); await apply(); } catch (error) { console.error(error.message); }
    };
    connection.on('connect', () => {
      connected = true;
      connection.write(`${JSON.stringify({ id: 'theme', method: 'events.subscribe', params: { subscriptions: [{ type: 'workspace.focused' }] } })}\n`);
    });
    connection.on('data', data => {
      text += data;
      const rows = text.split('\n');
      text = rows.pop();
      for (const row of rows.filter(Boolean)) {
        let message;
        try { message = JSON.parse(row); } catch { continue; }
        if (message.result) { shown = undefined; focus(); }                                // a herdr just met: its colours are not known
        else if (message.event === 'workspace_focused') focus(message.data.workspace_id);
      }
    });
    connection.on('error', () => { /* herdr is not running; close follows */ });
    connection.on('close', () => { connected = false; setTimeout(connect, RETRY_MS); });
  };
  withLock(CONFIG, async () => recover()).catch(error => console.error(error.message)).then(connect);

  // A colour chosen meanwhile (theme/colours.js) is taken up, and a window opened later, which has read the blue file, gets
  // the colours once more.
  setInterval(() => {
    if (connected) answered = Date.now();
    else if (Date.now() - answered >= GONE_MS) process.exit(0);
    if (busy || shown === undefined) return;
    wanted = hueOf(label);
    const now = windows();
    const isNew = Object.keys(now).some(pid => !known[pid]);
    known = now;
    if (isNew && wanted !== null) shown = undefined;
    apply();
  }, WINDOWS_MS);
}

if (require.main === module) {
  if (process.argv[2] === 'run') run();
  else if (process.argv[2] === 'recover') withLock(CONFIG, async () => recover());
  else {
    console.error('Användning: theme.js run --session <namn>');
    process.exit(1);
  }
}

module.exports = { recolour, recolourConfig, recover, reloadIn, windows, backgroundCode, sessionArg };
