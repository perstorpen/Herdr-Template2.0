#!/usr/bin/env node
'use strict';
// The first space shows $ab_1 … $ab_12 as sidebar rows. The box fills the space above "new"/"menu"
// within 5–12 rows. Herdr stores the divider position as a share of the window height in
// ~/.local/state/herdr/client-shell/local-*.json. A client reads it on attach.
// Its first two rows are the total: one number, every chat and every helper. It is built together with the agent box,
// sharing its edge, since a box of its own would take one more of the 12 rows from the list of chats.
//
// collect.js decides who is active. herdr-template (start.sh) starts one box per herdr session, in the background; it
// reports every two seconds, and the tokens expire soon after, so the box goes away when it stops instead of showing an old
// state. It ends by itself when its session has not answered for ten minutes.
//   node box.js run [--session <name>]     the loop (start.sh runs it)
//   node box.js once [--session <name>]    report once and print the box, for a test by hand
//   node box.js place [--session <name>]   put the line under the spaces right under an 8-row box (read when herdr attaches)
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cachedUsage, usageBox } = require('./usage.js');

const ROWS = 8;                 // the box's height when nothing says otherwise, and the one `place` aims at: with the GPT limit box all 12
const TOTAL_ROWS = 2;           // the total's title and its number, above the agent box's own rows
const MIN_ROWS = 5;             // the total, then the agent box's title, one row and its lower edge
const MAX_ROWS = 12;
const ABOVE = 2;                // the spaces header and the line under it
const CLIENT_DIR = path.join(os.homedir(), '.local', 'state', 'herdr', 'client-shell');
const WIDTH = 30;               // the sidebar is 36 wide (config): 3 to the left of a space's rows, 3 to the right
const INNER = WIDTH - 4;        // "│ " … " │"
const NAME = 11;
const SOURCE = 'agent-box';
const TTL_MS = 15 * 1000;
const EVERY_MS = 2000;
const GONE_MS = 10 * 60 * 1000;  // a session that has not answered this long is gone, and its box ends
const { collect, DATA_DIR } = require('./collect.js');
const CODEX_STATE = path.join(DATA_DIR, 'codex-agents.json');

// `--session <name>`: the herdr session the box belongs to (none: herdr's own default).
const sessionArg = (argv = process.argv) => {
  const at = argv.indexOf('--session');
  return at > 0 && argv[at + 1] ? argv[at + 1] : null;
};
const SESSION = sessionArg();

const fit = (text, width) => {
  const chars = [...String(text)];
  return chars.length > width ? `${chars.slice(0, width - 1).join('')}…` : chars.join('') + ' '.repeat(width - chars.length);
};
const line = text => `│ ${fit(text, INNER)} │`;
const top = title => `╭─ ${title} ${'─'.repeat(WIDTH - 5 - [...title].length)}╮`;
const bottom = () => `╰${'─'.repeat(WIDTH - 2)}╯`;
// The edge two boxes built together share: the lower one's title in it.
const divider = title => `├─ ${title} ${'─'.repeat(WIDTH - 5 - [...title].length)}┤`;

// Every agent there is now, as one number: the chats, and the helpers of each kind. A command a chat still runs (Jobb) is
// no agent.
const totalAgents = totals => totals.chats + totals.opus + totals.otherClaude + totals.astra;

// What one chat is doing, in the few characters there are: its helpers, else its own state. Every count is kept: a long
// form that does not fit gives way to a short one, never to a cut.
function detail(chat, room) {
  const counts = [['Opus', 'Op', chat.opus], ['Claude', 'Cl', chat.otherClaude], ['Astra', 'As', chat.astra], ['Jobb', 'Jb', chat.jobs]]
    .filter(([, , n]) => n);
  if (!counts.length) {
    if (chat.status === 'blocked') return 'väntar på dig';
    return chat.kind === 'codex' ? 'Codex arbetar' : 'arbetar';
  }
  const long = counts.map(([name, , n]) => `${name} ${n}`).join(' ');
  if (long.length <= room) return long;
  const short = counts.map(([, label, n]) => `${label} ${n}`).join(' ');
  return short.length <= room ? short : counts.map(([, label, n]) => `${label}${n}`).join(' ');
}

// The summary row: every kind's count, in the longest form that fits.
function summary(totals) {
  const kinds = [['Chatt', 'Ch', totals.chats], ['Opus', 'Op', totals.opus], ['Claude', 'Cl', totals.otherClaude], ['Astra', 'As', totals.astra],
    ['Jobb', 'Jb', totals.jobs]].filter(([name, , n]) => n || !['Claude', 'Jobb'].includes(name));
  for (const [form, gap] of [[0, '  '], [0, ' '], [1, ' ']]) {
    const text = kinds.map(kind => `${kind[form]} ${kind[2]}`).join(gap);
    if (text.length <= INNER) return text;
  }
  return kinds.map(kind => `${kind[1]}${kind[2]}`).join(' ');
}

// A chat's row: the detail whole, the name in what is left (at least 5).
function chatRow(chat) {
  const text = detail(chat, INNER - 6);
  return `${fit(chat.tab || chat.workspace || '?', Math.max(5, Math.min(NAME, INNER - text.length - 1)))} ${text}`;
}

// The box's rows from collect()'s answer; null means herdr could not be read, which the box says rather than show zero.
function render(state, height = ROWS) {
  height = Math.max(MIN_ROWS, Math.min(MAX_ROWS, height));
  const rows = [top('Agenter totalt'), line(state ? String(totalAgents(state.totals)) : '?'), divider('Aktiva agenter')];
  if (!state) {
    rows.push(line('Läget går inte att läsa'));
  } else {
    const { totals, chats, unowned } = state;
    const helpers = totals.opus + totals.otherClaude + totals.astra + (totals.jobs ?? 0);
    if (!totals.chats && !helpers) {
      rows.push(line('Inga aktiva agenter'));
    } else {
      rows.push(line(summary(totals)));
      const lines = chats.map(chatRow);
      if (unowned?.astra) lines.push(chatRow({ tab: 'okänd chatt', astra: unowned.astra, opus: 0, otherClaude: 0 }));
      const room = height - TOTAL_ROWS - 3;
      const shown = lines.length > room ? (room > 0 ? [...lines.slice(0, room - 1), `+${lines.length - room + 1} till`] : []) : lines;
      rows.push(...shown.map(line));
    }
  }
  while (rows.length < height - 1) rows.push(line(''));
  rows.length = height - 1;
  rows.push(bottom());
  return rows;
}

// The agent box with the GPT limit box under it (usage.js), together as tall as the room: the limit box keeps its 4 rows and
// the agent box takes the rest, still 5 rows at least, and both within herdr's 12.
function boxRows(state, height = ROWS, usage = []) {
  const agent = Math.max(MIN_ROWS, Math.min(MAX_ROWS - usage.length, height - usage.length));
  return [...render(state, agent), ...usage];
}

function herdr(...args) {
  // With a session named, a socket inherited from the shell that started the box must not send it to another session.
  const env = { ...process.env };
  if (SESSION) delete env.HERDR_SOCKET_PATH;
  const full = SESSION ? ['--session', SESSION, ...args] : args;
  const run = spawnSync(process.env.HERDR_BIN_PATH || 'herdr', full, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 5000, env });
  if (run.status !== 0) throw new Error(`herdr ${args.slice(0, 2).join(' ')}: ${(run.stderr || run.stdout || '').trim()}`);
  return run.stdout.trim().startsWith('{') ? JSON.parse(run.stdout).result : null;
}

function readState() {
  let snapshot;
  try { snapshot = herdr('api', 'snapshot').snapshot; } catch { return { snapshot: null, state: null }; }
  let codexState = {};
  try { codexState = JSON.parse(fs.readFileSync(CODEX_STATE, 'utf8')); } catch (error) {
    // No file is no helpers; a file that cannot be read or parsed is not knowing, which the box says.
    if (error.code !== 'ENOENT') return { snapshot, state: null };
  }
  try { return { snapshot, state: collect({ snapshot, codexState }) }; } catch { return { snapshot, state: null }; }
}

// The share of the window's height where the line under the spaces sits, as the newest client keeps it; herdr's own is half.
// A client file without one (the line never dragged) is at half too.
function splitShare() {
  let newest = null;
  let names = [];
  try { names = fs.readdirSync(CLIENT_DIR).filter(name => /^local-.*\.json$/.test(name)); } catch { /* none kept yet */ }
  for (const name of names) {
    const file = path.join(CLIENT_DIR, name);
    try {
      const share = JSON.parse(fs.readFileSync(file, 'utf8')).sidebar_section_split;
      const at = fs.statSync(file).mtimeMs;
      if (!newest || at > newest.at) newest = { share: Number.isFinite(share) ? share : 0.5, at, file };
    } catch { /* a file that cannot be read is passed over */ }
  }
  return newest ?? { share: 0.5, file: null };
}

const branchCache = new Map();
function hasBranch(cwd) {
  if (!cwd) return false;
  const cached = branchCache.get(cwd);
  if (cached && Date.now() - cached.at < 10000) return cached.yes;
  const run = spawnSync('git', ['-C', cwd, 'rev-parse', '--is-inside-work-tree'], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 2000 });
  const yes = run.status === 0 && run.stdout.trim() === 'true';
  branchCache.set(cwd, { yes, at: Date.now() });
  return yes;
}

// Only the header, first space's name and optional branch precede the box.
function prefixRows(snapshot, space) {
  const panes = snapshot.panes ?? [];
  const pane = panes.find(one => one.workspace_id === space.workspace_id && one.tab_id === space.active_tab_id)
    ?? panes.find(one => one.workspace_id === space.workspace_id);
  return ABOVE + 1 + (hasBranch(pane?.cwd) ? 1 : 0);
}

const layoutArea = snapshot => ((snapshot.layouts ?? []).find(one => one.tab_id === snapshot.focused_tab_id) ?? snapshot.layouts?.[0])?.area;

// The box's height that puts its lower edge right above "new"/"menu": herdr gives the spaces floor(share × height) rows.
function boxHeight(snapshot, space, share = splitShare().share) {
  const area = layoutArea(snapshot);
  if (!area?.height) return ROWS;
  return Math.floor(share * area.height) - prefixRows(snapshot, space);
}

let seq = Date.now();
function report() {
  const { snapshot, state } = readState();
  if (!snapshot) return null;
  const space = snapshot.workspaces?.[0];
  if (!space) return null;
  const rows = boxRows(state, boxHeight(snapshot, space), usageBox(cachedUsage(), { top, line, bottom }));
  // herdr drops a report whose seq isn't above the last one from this source, so seq follows the clock.
  seq = Math.max(seq + 1, Date.now());
  const unused = Array.from({ length: MAX_ROWS - rows.length }, (_, index) => ['--clear-token', `ab_${rows.length + index + 1}`]).flat();
  herdr('workspace', 'report-metadata', space.workspace_id, '--source', SOURCE, '--seq', String(seq), '--ttl-ms', String(TTL_MS),
    ...rows.flatMap((row, index) => ['--token', `ab_${index + 1}=${row}`]), ...unused);
  return rows;
}

// Writes the share that leaves a box of ROWS rows into the client's own file, for the window as it is now. A client reads it
// when it attaches; dragging the line afterwards changes it again, and the box follows within 5–12 rows.
function place() {
  const snapshot = herdr('api', 'snapshot').snapshot;
  const space = snapshot.workspaces?.[0];
  const area = layoutArea(snapshot);
  const { file } = splitShare();
  if (!space || !area?.height || !file) throw new Error('hittar inte första arbetsytan, fönstrets höjd eller herdrs klientfil');
  // An agent box of ROWS rows, with the GPT limit box's rows under it when there is one.
  const lines = prefixRows(snapshot, space) + ROWS + usageBox(cachedUsage(), { top, line, bottom }).length;
  const share = (lines + 0.5) / area.height;
  if (!(share > 0 && share < 1)) throw new Error(`fönstret är för lågt (${area.height} rader) för rutan`);
  const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, `${JSON.stringify({ ...kept, sidebar_section_split: share }, null, 2)}\n`);
  return { file, lines, height: area.height };
}

// One report every EVERY_MS, never two at once, never throwing. With a session named, the loop ends once the session has
// not answered for GONE_MS (it was closed); without one it runs on.
function start({ every = EVERY_MS, goneMs = SESSION ? GONE_MS : Infinity, step = report, now = Date.now, stop = () => process.exit(0) } = {}) {
  let busy = false;
  let answered = now();
  let timer = null;
  const tick = () => {
    if (busy) return;
    busy = true;
    try { if (step() !== null) answered = now(); } catch { /* the tokens expire and the box goes */ } finally { busy = false; }
    if (now() - answered >= goneMs) { clearInterval(timer); stop(); }
  };
  timer = setInterval(tick, every);
  tick();
  return timer;
}

if (require.main === module) {
  const mode = process.argv[2];
  if (mode === 'run') start();
  else if (mode === 'place') console.log(place());
  else if (mode === 'once') {
    const rows = report();
    console.log(rows ? rows.join('\n') : 'ingen arbetsyta, eller herdr svarar inte');
  } else {
    console.error('Användning: box.js run | once | place [--session <namn>]');
    process.exit(1);
  }
}

module.exports = { render, boxRows, totalAgents, line, top, bottom, report, start, boxHeight, sessionArg, ROWS, WIDTH, MIN_ROWS, MAX_ROWS };
