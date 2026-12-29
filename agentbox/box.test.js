'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { start, sessionArg, totalBox, spaceContent, spaceBox, shareRoom, allBoxes, tokensOf, mustSend, totalAgents, WIDTH, MAX_ROWS, TOTAL_ROWS, STANDARD_LINES } = require('./box.js');

const width = row => [...row].length;
const chat = (tab, more = {}) => ({ kind: 'claude', tab, workspaceId: 'app', workspace: 'App', status: 'working', busy: true,
  opus: 0, otherClaude: 0, astra: 0, jobs: 0, ...more });
const webb = (tab, more = {}) => chat(tab, { workspaceId: 'webb', workspace: 'Webb', ...more });
const state = (chats, bySpace = {}) => {
  const lost = Object.values(bySpace).reduce((sum, n) => sum + n, 0);
  const sum = kind => chats.reduce((total, one) => total + one[kind], 0);
  return { chats, unowned: { astra: lost, bySpace },
    totals: { chats: chats.length, opus: sum('opus'), otherClaude: sum('otherClaude'), astra: sum('astra') + lost, jobs: sum('jobs') } };
};
const LIMIT = ['├─ GPT-gräns · nollställs ───┤', '│ 5 h    58 %   12:58        │', '│ Vecka  76 %   sön 17:18    │', `╰${'─'.repeat(WIDTH - 2)}╯`];
const snapshot = (labels = ['Webb', 'App'], height = 69) => ({
  workspaces: labels.map(label => ({ workspace_id: label === 'App' ? 'app' : label.toLowerCase(), label, active_tab_id: 't' })),
  panes: [], focused_tab_id: 't', layouts: [{ tab_id: 't', area: { height } }],
});
const whole = rows => {
  for (const row of rows) assert.strictEqual(width(row), WIDTH, row);
  assert.match(rows[0], /^╭/);
  assert.match(rows.at(-1), /^╰─+╯$/);
};
const box = (one, id = 'app', room) => spaceBox(spaceContent(one, id), room);

test('the box on top is the total of every space, and how many of them are Opus and Astra', () => {
  assert.strictEqual(totalAgents({ chats: 2, opus: 1, otherClaude: 1, astra: 3, jobs: 4 }), 7);
  const rows = totalBox(state([chat('Bygge', { opus: 2, astra: 1 }), webb('Webb Bygge')], { webb: 1 }));
  whole(rows);
  assert.strictEqual(rows.length, 3);
  assert.match(rows[0], /Agenter totalt/);
  assert.match(rows[1], /^│ 6   Opus 4   Astra 2 +│$/);
  assert.match(totalBox(state([]))[1], /^│ 0   Opus 0   Astra 0 +│$/);
  assert.match(totalBox(null)[1], /^│ \? +│$/);
  // a command a chat still runs is no agent
  assert.match(totalBox(state([chat('Bygge', { status: 'idle', busy: false, jobs: 2 })]))[1], /^│ 1   Opus 1   Astra 0 +│$/);
  // a Codex window is Astra's, a helper on another Claude model is counted with Opus: the two add up to the total
  assert.match(totalBox(state([chat('Bygge', { otherClaude: 1 }), chat('Codex', { kind: 'codex' })]))[1], /^│ 3   Opus 2   Astra 1 +│$/);
});

test('large and mixed counts are never cut away', () => {
  const rows = totalBox({ chats: [], unowned: {}, totals: { chats: 11, opus: 12, otherClaude: 10, astra: 15, jobs: 0 } });
  whole(rows);
  assert.match(rows[1], /^│ 48   Opus 33   Astra 15 +│$/);
  const crowded = box(state([chat('X', { status: 'idle', busy: false, opus: 12, otherClaude: 10, astra: 1, jobs: 2 })]));
  assert.match(crowded[1], /Op12 Cl10 As1 Jb2/);
  whole(crowded);
  assert.doesNotMatch([...rows, ...crowded].join('\n'), /…/);
});

test('a space\'s box has its own chats with their helpers, and none of another space\'s', () => {
  const both = state([webb('Webb Bygge', { opus: 1 }), webb('Codex', { kind: 'codex' }), chat('Bygge', { opus: 2, astra: 1, status: 'idle' }),
    chat('Side Quests'), chat('Questions', { status: 'blocked' })], { app: 1 });
  const app = box(both, 'app');
  whole(app);
  assert.match(app[0], /Aktiva agenter · 7 /);
  assert.match(app[1], /Bygge +Opus 2 Astra 1/);
  assert.match(app[2], /Side Quests arbetar/);
  assert.match(app[3], /Questions +väntar på dig/);
  assert.match(app[4], /okänd chatt Astra 1/);
  const other = box(both, 'webb');
  assert.match(other[0], /Aktiva agenter · 3 /);
  // the space's name stands right above, so the tab goes without it
  assert.match(other[1], /^│ Bygge +Opus 1/);
  assert.match(other[2], /^│ Codex +Codex arbetar/);
  assert.doesNotMatch(other.join('\n'), /Side|Quests|okänd/);
  // the boxes' counts add up to the total
  assert.match(totalBox(both)[1], /^│ 10   Opus 7   Astra 3 +│$/);
});

test('a space with nothing active says so, and one that cannot be read says that', () => {
  const none = box(state([webb('Webb Bygge')]), 'app');
  assert.match(none[0], /^╭─ Aktiva agenter ─+╮$/);
  assert.match(none.join('\n'), /Inga aktiva agenter/);
  assert.match(box(null).join('\n'), /Läget går inte att läsa/);
  whole(none);
  assert.strictEqual(none.length, STANDARD_LINES + 2);
});

test('an idle chat with commands still running shows them', () => {
  assert.match(box(state([chat('Bygge', { status: 'idle', busy: false, jobs: 2 })])).join('\n'), /Bygge +Jobb 2/);
});

test('more chats than room end in a count of the rest, and long names are cut', () => {
  const rows = box(state(Array.from({ length: 7 }, (_, i) => chat(`Ett mycket långt fliknamn ${i}`))));
  whole(rows);
  assert.strictEqual(rows.length, MAX_ROWS);
  assert.match(rows[1], /Ett mycket…/);
  assert.match(rows[5], /\+3 till/);
  assert.match(box(state([chat('A'), chat('B')]), 'app', 1)[1], /\+2 till/);
});

test('the GPT limit is the lower part of the total\'s box, in no project\'s', () => {
  const rows = totalBox(state([chat('Bygge')]), LIMIT);
  whole(rows);
  assert.strictEqual(rows.length, TOTAL_ROWS);
  assert.match(rows[1], /^│ 1 /);
  assert.deepStrictEqual(rows.slice(2), LIMIT);
  for (const labels of [['Webb', 'App'], ['App', 'Webb', 'Nytt']]) {
    const boxes = allBoxes(snapshot(labels), state([chat('Bygge')]), LIMIT, 0.9);
    assert.deepStrictEqual(boxes.map(one => one.total.length), labels.map((_, index) => (index ? 0 : TOTAL_ROWS)));
    for (const one of boxes) {
      whole(one.box);
      assert.doesNotMatch(one.box.join('\n'), /GPT|Vecka/);
    }
  }
});

test('the boxes are equally tall, and shrink to one line at least when the room is short', () => {
  assert.deepStrictEqual(shareRoom(2, 99), [5, 5]);
  assert.deepStrictEqual(shareRoom(2, 11), [4, 3]);
  assert.deepStrictEqual(shareRoom(2, 0), [1, 1]);
});

test('the boxes end within the rows herdr gives the spaces', () => {
  const many = state([...Array.from({ length: 6 }, (_, i) => webb(`L${i}`)), ...Array.from({ length: 6 }, (_, i) => chat(`B${i}`))]);
  // header 2, total and limit 6, two names, gap 1
  for (const rows of [25, 21, 17]) {
    const boxes = allBoxes(snapshot(undefined, rows), many, LIMIT, 1);
    assert.strictEqual(11 + boxes.reduce((sum, one) => sum + one.box.length, 0), rows);
  }
});

test('every token has a row or is cleared, and herdr\'s row list places each of them, 16 rows at most', () => {
  const [first, second] = allBoxes(snapshot(), state([]), LIMIT, 0.9).map(tokensOf);
  assert.deepStrictEqual(Object.keys(first), Object.keys(second));
  // moved in by a blank herdr does not trim, as the other rows of the space are
  assert.match(first.at_1, /^\u2800\u2800╭─ Agenter totalt/);
  assert.deepStrictEqual([second.at_1, second.at_2, second.at_6], ['\u2800', null, null]);
  assert.strictEqual(first.at_6, LIMIT[3]);
  assert.ok(first.ab_7 && second.ab_7);
  const config = fs.readFileSync(path.join(__dirname, '..', 'config', 'herdr-config.toml'), 'utf8').split('[ui.sidebar.spaces]')[1].replace(/^\s*#.*$/gm, '');
  const placed = [...config.matchAll(/\$(a[bt]_\w+)/g)].map(match => match[1]);
  assert.deepStrictEqual(placed, Object.keys(first));
  assert.ok(config.match(/\[[^\[\]]+\]/g).length <= 16);
});

test('rows are sent when they changed, when herdr lost them, and in time before they expire', () => {
  const tokens = { at_1: null, ab_1: 'x' };
  assert.strictEqual(mustSend({ workspace_id: 'app', tokens: { ab_1: 'x' } }, tokens, 1000, 0), true);       // never sent
  assert.strictEqual(mustSend({ workspace_id: 'app', tokens: { ab_1: 'x' } }, tokens, 3000, 1000), false);
  assert.strictEqual(mustSend({ workspace_id: 'app', tokens: { ab_1: 'y' } }, tokens, 3000, 1000), true);
  assert.strictEqual(mustSend({ workspace_id: 'app', tokens: { ab_1: 'x', at_1: 'z' } }, tokens, 3000, 1000), true);
  assert.strictEqual(mustSend({ workspace_id: 'app' }, tokens, 3000, 1000), true);
  assert.strictEqual(mustSend({ workspace_id: 'app', tokens: { ab_1: 'x' } }, tokens, 9000, 1000), true);
});

test('the session is read from --session', () => {
  assert.strictEqual(sessionArg(['node', 'box.js', 'run', '--session', 'abc']), 'abc');
  assert.strictEqual(sessionArg(['node', 'box.js', 'run']), null);
  assert.strictEqual(sessionArg(['node', 'box.js', 'run', '--session']), null);
});

test('the loop ends once its session has not answered for the whole wait, and not before', async () => {
  let clock = 0;
  let answers = true;
  let stopped = 0;
  const timer = start({ every: 1, ask: () => {}, goneMs: 100, now: () => clock, stop: () => { stopped++; }, step: () => (answers ? [] : null) });
  const wait = () => new Promise(done => setTimeout(done, 15));
  clock = 50; await wait();
  answers = false;
  clock = 140; await wait();
  assert.strictEqual(stopped, 0, 'only 90 ms without an answer');
  clock = 160; await wait();
  assert.strictEqual(stopped, 1, 'gone for 110 ms');
  clearInterval(timer);
});

test('each space gets its own rows from a real run, the total only the first, and the session is named to herdr', t => {
  const os = require('node:os');
  const { execFileSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'box-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const clients = path.join(root, '.local/state/herdr/client-shell');
  fs.mkdirSync(clients, { recursive: true });
  const client = path.join(clients, 'local-test.json');
  fs.writeFileSync(client, '{}');
  const data = path.join(root, 'data');
  fs.mkdirSync(data);
  fs.writeFileSync(path.join(data, 'codex-agents.json'), JSON.stringify({ live: { pane: 'live', owner_pane: 'chat' } }));
  const snap = {
    workspaces: [{ workspace_id: 'first', label: 'Projekt' }, { workspace_id: 'second', label: 'Annat' }],
    layouts: [{ area: { height: 60 } }],
    panes: [{ workspace_id: 'first', pane_id: 'chat', cwd: root }, { workspace_id: 'second', pane_id: 'live' }],
    agents: [{ workspace_id: 'first', pane_id: 'chat', agent: 'claude', agent_status: 'idle' }, { pane_id: 'live', agent: 'codex', agent_status: 'working' }],
  };
  const bin = path.join(root, 'herdr');
  fs.writeFileSync(bin, `#!/bin/sh
if [ "$1" = --session ]; then printf '%s %s' "$2" "\${HERDR_SOCKET_PATH-none}" > "$HOME/session"; shift 2; fi
case "$1" in
  api) printf '%s' "$SNAPSHOT" ;;
  workspace) printf '%s\\n' "$@" > "$HOME/report-$3" ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const run = (...mode) => execFileSync(process.execPath, [require.resolve('./box'), ...mode], { encoding: 'utf8', env: { ...process.env, HOME: root,
    CODEX_HOME: path.join(root, '.codex'), HERDR_TEMPLATE_DATA: data, HERDR_SOCKET_PATH: '/elsewhere.sock', HERDR_BIN_PATH: bin, SNAPSHOT: JSON.stringify({ result: { snapshot: snap } }) } });
  run('place');
  // header 2, total 3 (no limit known), two names, gap 1, two boxes
  assert.strictEqual(Math.floor(JSON.parse(fs.readFileSync(client)).sidebar_section_split * 60), 8 + 2 * MAX_ROWS);
  run('once', '--session', 'mitt-projekt');
  assert.strictEqual(fs.readFileSync(path.join(root, 'session'), 'utf8'), 'mitt-projekt none');
  const report = id => fs.readFileSync(path.join(root, `report-${id}`), 'utf8').split('\n');
  assert.ok(report('first').some(one => /^at_2=│ 2   Opus 1   Astra 1/.test(one)));
  assert.ok(report('first').some(one => /^ab_2=│ Projekt +Astra 1/.test(one)));
  assert.ok(report('second').includes('at_1=\u2800'));
  assert.ok(report('second').some(one => /^ab_2=│ Inga aktiva agenter/.test(one)));
});
