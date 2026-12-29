#!/usr/bin/env node
'use strict';
// The agent boxes in herdr's sidebar: one under every space (project), with the chats active there and the helpers each has
// made, and above all the spaces one with the total, how many of them are Opus and Astra, and the GPT limit (usage.js).
//
// herdr has no windows of its own to add to its sidebar, so a box is rows of a space: tokens set here through workspace
// metadata and placed by [ui.sidebar.spaces] in config/herdr-config.toml. herdr shows the same row list for every space and
// allows 16 rows in it: $at_1 … $at_6 above the space's name (the total: only the first space gets them, so it stands above
// them all), the name, its branch, and $ab_1 … $ab_7 (the space's own box).
//
// A box has room for STANDARD_LINES chats, whether they are active or not, so the rows under it do not move. The spaces' part of
// the sidebar ends at the line with "new" and "menu", which herdr keeps per client as a share of the window's height
// (~/.local/state/herdr/client-shell/local-*.json, sidebar_section_split; dragging it changes it, and a client reads it when
// it attaches). In less room the boxes shrink; `node box.js place` writes the share that ends right under the last box.
//
// collect.js decides who is active. start.sh starts one of these per herdr session (lib/background.sh), and it looks every two
// seconds; the tokens expire soon after, so the boxes go away when it stops instead of showing an old state. It ends by itself
// when its session has not answered for ten minutes.
//   node box.js run [--session <name>]     the loop
//   node box.js once [--session <name>]    report once and print the boxes, for a test by hand
//   node box.js place [--session <name>]   put the line under the spaces right under the last box (read when herdr attaches)
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { cachedUsage, keepAsking, usageBox } = require('./usage.js');

const TOTAL_ROWS = 6;           // $at_1 … $at_6: the total, and the GPT limit under it
const MAX_ROWS = 7;             // $ab_1 … $ab_7: herdr's 16 rows hold them, the total's, the name and the branch
const FRAME = 2;                // a box's upper and lower edge
const STANDARD_LINES = MAX_ROWS - FRAME;   // the chats a box has room for: a space's four and its Codex window
// herdr trims ordinary blanks away, not this one (the empty Braille pattern). It draws a space's first row two columns to the
// left of its others: the total's upper edge is moved in by it, and every other space starts with an empty row of it, the gap
// to the space above, so that all the names stand in line.
const BLANK = '\u2800';
const ABOVE = 2;                // the spaces header and the line under it
const ROW_GAP = 1;              // the empty row a space below the first starts with ([ui.sidebar.spaces] row_gap is 0)
const CLIENT_DIR = path.join(os.homedir(), '.local', 'state', 'herdr', 'client-shell');
const WIDTH = 30;               // the sidebar is 36 wide (config): 3 to the left of a space's rows, 3 to the right
const INNER = WIDTH - 4;        // "│ " … " │"
const NAME = 11;
const SOURCE = 'agent-box';
const TTL_MS = 15 * 1000;
const EVERY_MS = 2000;
const RENEW_MS = 5 * 1000;      // unchanged rows are sent again this often, well before they expire
const GONE_MS = 10 * 60 * 1000;  // a session that has not answered this long is gone, and its boxes end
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
// The edge two parts of a box share: the lower one's title in it.
const divider = title => `├─ ${title} ${'─'.repeat(WIDTH - 5 - [...title].length)}┤`;

// Every agent there is now, as one number: the chats, and the helpers of each kind. A command a chat still runs
// (Jobb) is no agent.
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

// Every agent there is by whose model it runs: Opus (the Claude chats and their Claude helpers) and Astra (the Codex windows
// and the Codex helpers). The two add up to totalAgents. A chat is no kind of its own here.
function byModel({ chats, totals }) {
  const codex = chats.filter(chat => chat.kind === 'codex').length;
  return { opus: totals.chats - codex + totals.opus + totals.otherClaude, astra: codex + totals.astra };
}

// A chat's row: the detail whole, the name in what is left (at least 5). A tab that begins with its space's name ("Webb
// Bygge" in Webb) goes without it: the box sits under that name.
function chatRow(chat) {
  const text = detail(chat, INNER - 6);
  const space = `${chat.workspace} `;
  const tab = chat.workspace && chat.tab?.startsWith(space) && chat.tab.length > space.length ? chat.tab.slice(space.length) : chat.tab;
  return `${fit(tab || chat.workspace || '?', Math.max(5, Math.min(NAME, INNER - text.length - 1)))} ${text}`;
}

// The box above all the spaces, from collect()'s answer: the number of agents in every space together, then how many of them
// are Opus and how many Astra, and under them the GPT limit (`usage`: its rows from the shared edge down, usageBox). null means herdr could not be
// read, which the boxes say rather than show zero.
function totalBox(state, usage = []) {
  const models = state && byModel(state);
  const text = state ? `${totalAgents(state.totals)}   Opus ${models.opus}   Astra ${models.astra}` : '?';
  return [top('Agenter totalt'), line(text), ...(usage.length ? usage : [bottom()])];
}

// What a space's box has to say: the number of agents there (null: not known) and one row per chat.
function spaceContent(state, workspaceId) {
  if (!state) return { count: null, lines: ['Läget går inte att läsa'] };
  const chats = state.chats.filter(chat => chat.workspaceId === workspaceId);
  const lines = chats.map(chatRow);
  // A Codex helper whose chat is not known belongs to the space its own pane is in.
  const astra = state.unowned?.bySpace?.[workspaceId] ?? 0;
  if (astra) lines.push(chatRow({ tab: 'okänd chatt', astra, opus: 0, otherClaude: 0 }));
  const count = chats.reduce((sum, chat) => sum + 1 + chat.opus + chat.otherClaude + chat.astra, astra);
  return { count, lines: lines.length ? lines : ['Inga aktiva agenter'] };
}

// A space's box with room for `room` chats.
function spaceBox({ count, lines }, room = STANDARD_LINES) {
  const shown = lines.length > room ? [...lines.slice(0, room - 1), `+${lines.length - room + 1} till`] : lines;
  const filled = [...shown, ...Array(room - shown.length).fill('')];
  return [top(count ? `Aktiva agenter · ${count}` : 'Aktiva agenter'), ...filled.map(line), bottom()];
}

// How many chats each of `count` boxes has room for, in the `rows` there are for all of them together. The last gives way
// first, and every box keeps one line.
function shareRoom(count, rows) {
  const rooms = Array(count).fill(STANDARD_LINES);
  let over = count * (STANDARD_LINES + FRAME) - rows;
  for (; over > 0 && Math.max(...rooms) > 1; over--) rooms[rooms.lastIndexOf(Math.max(...rooms))]--;
  return rooms;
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

// How many rows a space's own rows take: its name, and its branch when its folder is in git.
function spaceRows(snapshot, space) {
  const panes = (snapshot.panes ?? []).filter(one => one.workspace_id === space.workspace_id);
  const pane = panes.find(one => one.tab_id === space.active_tab_id) ?? panes[0];
  return 1 + (hasBranch(pane?.cwd) ? 1 : 0);
}

const layoutArea = snapshot => ((snapshot.layouts ?? []).find(one => one.tab_id === snapshot.focused_tab_id) ?? snapshot.layouts?.[0])?.area;

// The rows the spaces take without their boxes: the header, the box on top, every space's own rows and the gaps between them.
function rowsWithoutBoxes(snapshot, usage) {
  const spaces = snapshot.workspaces ?? [];
  return ABOVE + totalBox(null, usage).length + spaces.reduce((sum, space) => sum + spaceRows(snapshot, space), 0) + ROW_GAP * (spaces.length - 1);
}

// Every space's rows: { id, total, box }, `total` only for the first. herdr gives the spaces floor(share × height) rows.
function allBoxes(snapshot, state, usage = [], share = splitShare().share) {
  const height = layoutArea(snapshot)?.height;
  const spaces = snapshot.workspaces ?? [];
  const rooms = shareRoom(spaces.length, height ? Math.floor(share * height) - rowsWithoutBoxes(snapshot, usage) : Infinity);
  return spaces.map((space, index) => ({
    id: space.workspace_id,
    total: index === 0 ? totalBox(state, usage) : [],
    box: spaceBox(spaceContent(state, space.workspace_id), rooms[index]),
  }));
}

// The tokens of one space: those with a row, and null for those it must not have (the total, once another space is first).
function tokensOf({ total, box }) {
  const named = (prefix, rows, most) => Array.from({ length: most }, (_, index) => [`${prefix}_${index + 1}`, rows[index] ?? null]);
  const above = total.length ? [BLANK.repeat(2) + total[0], ...total.slice(1)] : [BLANK];
  return Object.fromEntries([...named('at', above, TOTAL_ROWS), ...named('ab', box, MAX_ROWS)]);
}

const sent = new Map();          // space id → when its rows were last sent
// Whether herdr lacks these tokens as they should be, or holds them for only a little longer.
function mustSend(space, tokens, now = Date.now(), lastSent = sent.get(space.workspace_id)) {
  if (!lastSent || now - lastSent >= RENEW_MS) return true;
  return Object.entries(tokens).some(([name, value]) => (space.tokens?.[name] ?? null) !== value);
}

const limitRows = () => usageBox(cachedUsage(), { top: divider, line, bottom });

let seq = Date.now();
function report() {
  const { snapshot, state } = readState();
  if (!snapshot?.workspaces?.length) return null;
  const boxes = allBoxes(snapshot, state, limitRows());
  for (const [index, one] of boxes.entries()) {
    const tokens = tokensOf(one);
    if (!mustSend(snapshot.workspaces[index], tokens)) continue;
    // herdr drops a report whose seq isn't above the last one from this source, so seq follows the clock.
    seq = Math.max(seq + 1, Date.now());
    try {
      herdr('workspace', 'report-metadata', one.id, '--source', SOURCE, '--seq', String(seq), '--ttl-ms', String(TTL_MS),
        ...Object.entries(tokens).flatMap(([name, value]) => (value === null ? ['--clear-token', name] : ['--token', `${name}=${value}`])));
      sent.set(one.id, Date.now());
    } catch { sent.delete(one.id); /* a space closed meanwhile keeps no other from its box */ }
  }
  return boxes;
}

// Writes the share that ends right under the last box into the client's own file, for the window as it is now and boxes of full
// height. A client reads it when it attaches; dragging the line afterwards changes it again.
function place() {
  const snapshot = herdr('api', 'snapshot').snapshot;
  const area = layoutArea(snapshot);
  const { file } = splitShare();
  if (!snapshot.workspaces?.length || !area?.height || !file) throw new Error('hittar inga arbetsytor, fönstrets höjd eller herdrs klientfil');
  const lines = rowsWithoutBoxes(snapshot, limitRows()) + snapshot.workspaces.length * MAX_ROWS;
  const share = (lines + 0.5) / area.height;
  if (!(share > 0 && share < 1)) throw new Error(`fönstret är för lågt (${area.height} rader) för rutorna`);
  const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  fs.writeFileSync(file, `${JSON.stringify({ ...kept, sidebar_section_split: share }, null, 2)}\n`);
  return { file, lines, height: area.height };
}

// One report every EVERY_MS, never two at once, never throwing. With a session named, the loop ends once the session has
// not answered for GONE_MS (it was closed); without one it runs on.
function start({ every = EVERY_MS, goneMs = SESSION ? GONE_MS : Infinity, step = report, ask = keepAsking, now = Date.now, stop = () => process.exit(0) } = {}) {
  let busy = false;
  let answered = now();
  let timer = null;
  const tick = () => {
    if (busy) return;
    busy = true;
    ask();
    try { if (step() !== null) answered = now(); } catch { /* the tokens expire and the boxes go */ } finally { busy = false; }
    if (now() - answered >= goneMs) { clearInterval(timer); stop(); }
  };
  timer = setInterval(tick, every);
  tick();
  return timer;
}

if (require.main === module) {
  const mode = process.argv[2];
  // collect.js asks herdr itself, about this session too.
  if (SESSION) process.env.HERDR_SOCKET_PATH = path.join(os.homedir(), '.config', 'herdr', 'sessions', SESSION, 'herdr.sock');
  if (mode === 'run') start();
  else if (mode === 'place') console.log(place());
  else if (mode === 'once') {
    const boxes = report();
    console.log(boxes ? boxes.map(one => [one.id, ...one.total, ...one.box].join('\n')).join('\n\n') : 'inga arbetsytor, eller herdr svarar inte');
  } else {
    console.error('Användning: box.js run | once | place [--session <namn>]');
    process.exit(1);
  }
}

module.exports = { start, sessionArg, totalBox, spaceContent, spaceBox, shareRoom, allBoxes, tokensOf, mustSend, totalAgents, limitRows, line, top, divider, bottom, WIDTH, MAX_ROWS, TOTAL_ROWS, STANDARD_LINES };
