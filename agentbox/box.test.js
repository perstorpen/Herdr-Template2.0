'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { render, totalAgents, start, sessionArg, ROWS, WIDTH, MIN_ROWS, MAX_ROWS } = require('./box.js');

const width = row => [...row].length;
const chat = (tab, more = {}) => ({ kind: 'claude', tab, status: 'working', busy: true, opus: 0, otherClaude: 0, astra: 0, jobs: 0, ...more });
const state = (chats, unowned = { astra: 0 }) => ({
  chats,
  unowned,
  totals: chats.reduce((sum, one) => ({ chats: sum.chats + 1, opus: sum.opus + one.opus, otherClaude: sum.otherClaude + one.otherClaude,
    astra: sum.astra + one.astra, jobs: sum.jobs + one.jobs }),
    { chats: 0, opus: 0, otherClaude: 0, astra: unowned.astra, jobs: 0 }),
});

test('the box always has the same height and width, so the line under it can stay flush', () => {
  for (const one of [null, state([]), state([chat('Byggprojekt')]), state(Array.from({ length: 9 }, (_, i) => chat(`Chatt ${i}`, { opus: 1 })))]) {
    const rows = render(one);
    assert.strictEqual(rows.length, ROWS);
    for (const row of rows) assert.strictEqual(width(row), WIDTH, row);
    assert.match(rows[0], /^╭─ Agenter totalt ─+╮$/);
    assert.match(rows[2], /^├─ Aktiva agenter ─+┤$/);
    assert.match(rows.at(-1), /^╰─+╯$/);
  }
});

test('it says when nothing runs, and when it cannot tell', () => {
  assert.match(render(state([])).join('\n'), /Inga aktiva agenter/);
  assert.match(render(null).join('\n'), /Läget går inte att läsa/);
});

test('it counts each kind and names the chat each helper works for', () => {
  const rows = render(state([chat('Byggprojekt', { opus: 2, astra: 1, status: 'idle' }), chat('Sidoprojekt'), chat('Frågor', { status: 'blocked' })], { astra: 1 }), 9);
  assert.match(rows[3], /Chatt 3 +Opus 2 +Astra 2/);
  assert.match(rows[4], /Byggprojekt Opus 2 Astra 1/);
  assert.match(rows[5], /Sidoprojekt arbetar/);
  assert.match(rows[6], /Frågor +väntar på dig/);
  assert.match(rows[7], /okänd chatt Astra 1/);
});

test('more chats than rows end in a count of the rest, and long names are cut', () => {
  const rows = render(state(Array.from({ length: 7 }, (_, i) => chat(`Ett mycket långt fliknamn ${i}`))));
  assert.match(rows[ROWS - 2], /\+5 till/);
  assert.match(rows[4], /Ett mycket…/);
});

test('a Codex chat and a non-Opus Claude helper are said as such', () => {
  const rows = render(state([chat('Codex', { kind: 'codex' }), chat('Fetch', { otherClaude: 1 })]));
  assert.match(rows.join('\n'), /Codex arbetar/);
  assert.match(rows.join('\n'), /Fetch +Claude 1/);
  assert.match(rows[3], /Cl(aude)? 1/);
});

test('mixed and large counts are never cut away', () => {
  const one = chat('Byggprojekt', { opus: 1, otherClaude: 1, astra: 2, status: 'idle' });
  const rows = render({ chats: [one], unowned: { astra: 0 }, totals: { chats: 1, opus: 1, otherClaude: 1, astra: 2 } });
  assert.match(rows[3], /Ch(att)? 1.*Op(us)? 1.*Cl(aude)? 1.*As(tra)? 2/);
  assert.match(rows[4], /Op(us)? 1 Cl(aude)? 1 As(tra)? 2/);
  const big = render({ chats: [chat('X', { opus: 12, otherClaude: 10, astra: 15 })], unowned: { astra: 0 }, totals: { chats: 11, opus: 12, otherClaude: 10, astra: 15 } });
  assert.match(big[1], /^│ 48 +│$/);
  assert.match(big[3], /11.*12.*10.*15/);
  assert.match(big[4], /12.*10.*15/);
  for (const row of [...rows, ...big]) assert.strictEqual(width(row), WIDTH, row);
  assert.doesNotMatch([...rows, ...big].join('\n'), /…/);
});

test('the box takes the height it is given, 5 to 12 rows, and stays whole', () => {
  const many = state(Array.from({ length: 12 }, (_, i) => chat(`Chatt ${i}`, { opus: 1 })));
  for (const height of [1, 3, 4, 7, 9, 12, 20]) {
    for (const one of [null, state([]), state([chat('Byggprojekt')]), many]) {
      const rows = render(one, height);
      assert.strictEqual(rows.length, Math.max(MIN_ROWS, Math.min(MAX_ROWS, height)), `height ${height}`);
      assert.match(rows[0], /^╭/);
      assert.match(rows.at(-1), /^╰/);
      for (const row of rows) assert.strictEqual(width(row), WIDTH, row);
    }
  }
  assert.match(render(many, 12).join('\n'), /\+6 till/);
});

test('first space gets the box above the divider and uses the template helper files', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'box-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const clients = path.join(root, '.local/state/herdr/client-shell');
  fs.mkdirSync(clients, { recursive: true });
  const client = path.join(clients, 'local-test.json');
  fs.writeFileSync(client, '{}');
  const data = path.join(root, 'data');
  fs.mkdirSync(path.join(data, 'codex-runs', 'done'), { recursive: true });
  fs.writeFileSync(path.join(data, 'codex-runs', 'done', 'exit'), '0');
  fs.writeFileSync(path.join(data, 'codex-agents.json'), JSON.stringify({
    done: { pane: 'done', mode: 'exec' }, live: { pane: 'live', owner_pane: 'chat' },
  }));
  const snapshot = {
    workspaces: [{ workspace_id: 'first', label: 'Projekt' }, { workspace_id: 'second' }],
    layouts: [{ area: { height: 40 } }],
    panes: [{ workspace_id: 'first', pane_id: 'chat', cwd: root }, { pane_id: 'done' }, { pane_id: 'live' }],
    agents: [{ workspace_id: 'first', pane_id: 'chat', agent: 'claude', agent_status: 'idle' },
      { pane_id: 'live', agent: 'codex', agent_status: 'working' }],
  };
  const bin = path.join(root, 'herdr');
  fs.writeFileSync(bin, `#!/bin/sh
if [ "$1" = --session ]; then printf '%s %s' "$2" "\${HERDR_SOCKET_PATH-none}" > "$HOME/session"; shift 2; fi
case "$1" in
  api) printf '%s' "$SNAPSHOT" ;;
  workspace) printf '%s\\n' "$@" > "$HOME/report" ;;
  *) exit 1 ;;
esac
`, { mode: 0o755 });
  const run = (...mode) => {
    const output = path.join(root, 'output');
    const fd = fs.openSync(output, 'w');
    try {
      execFileSync(process.execPath, [require.resolve('./box'), ...mode], {
        stdio: ['ignore', fd, 'inherit'], env: { ...process.env, HOME: root, HERDR_TEMPLATE_DATA: data, HERDR_SOCKET_PATH: '/elsewhere.sock',
          HERDR_BIN_PATH: bin, SNAPSHOT: JSON.stringify({ result: { snapshot } }) },
      });
    } finally {
      fs.closeSync(fd);
    }
    return fs.readFileSync(output, 'utf8');
  };
  run('place');
  assert.strictEqual(Math.floor(JSON.parse(fs.readFileSync(client)).sidebar_section_split * 40), 3 + ROWS);
  const rows = run('once').trimEnd().split('\n');
  assert.strictEqual(rows.length, ROWS);
  assert.match(rows[1], /^│ 2 +│$/);   // the chat and its Astra helper
  assert.match(rows[4], /Projekt +Astra 1/);
  const args = fs.readFileSync(path.join(root, 'report'), 'utf8').trimEnd().split('\n');
  assert.deepStrictEqual(args.slice(0, 3), ['workspace', 'report-metadata', 'first']);
  assert.ok(args.includes(`ab_${ROWS}=` + rows.at(-1)));
  assert.deepStrictEqual(args.slice(-8), [9, 10, 11, 12].flatMap(i => ['--clear-token', 'ab_' + i]));
  assert.ok(!fs.existsSync(path.join(root, 'session')), 'no session named, none passed');
  run('once', '--session', 'mitt-projekt');
  // The session is named to herdr, and a socket inherited from another session is not passed on.
  assert.strictEqual(fs.readFileSync(path.join(root, 'session'), 'utf8'), 'mitt-projekt none');
  execFileSync('git', ['init', '-q', root], { stdio: 'ignore' });
  assert.strictEqual(run('once').trimEnd().split('\n').length, ROWS - 1);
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
  const timer = start({ every: 1, goneMs: 100, now: () => clock, stop: () => { stopped++; }, step: () => (answers ? [] : null) });
  const wait = () => new Promise(done => setTimeout(done, 15));
  clock = 50; await wait();
  answers = false;
  clock = 140; await wait();
  assert.strictEqual(stopped, 0, 'only 90 ms without an answer');
  clock = 160; await wait();
  assert.strictEqual(stopped, 1, 'gone for 110 ms');
  clearInterval(timer);
});

test('idle chats show running jobs and the summary omits zero jobs', () => {
  const rows = render(state([chat('Byggprojekt', { status: 'idle', busy: false, jobs: 2 })]));
  assert.match(rows[3], /Jb 2/);
  assert.match(rows[4], /Byggprojekt Jobb 2/);
  assert.doesNotMatch(render(state([chat('Test')])).join('\n'), /Jobb|Jb/);
  const jobsOnly = state([]);
  jobsOnly.totals.jobs = 2;
  assert.doesNotMatch(render(jobsOnly).join('\n'), /Inga aktiva agenter/);
});

test('all four counts fit on a crowded chat row', () => {
  const rows = render(state([chat('X', { status: 'idle', busy: false, opus: 12, otherClaude: 10, astra: 1, jobs: 2 })]));
  assert.match(rows[3], /Jb 2/);
  assert.match(rows[4], /Op12 Cl10 As1 Jb2/);
  for (const row of rows) assert.equal(width(row), WIDTH);
});

test('the top of the box is one number: every chat and every helper, a chat\'s running commands not counted', () => {
  const total = rows => rows[1].replace(/[│ ]/g, '');
  assert.strictEqual(totalAgents({ chats: 2, opus: 1, otherClaude: 1, astra: 3, jobs: 4 }), 7);
  // 3 chats, 2 Opus helpers, 1 Astra helper of a chat and 1 whose chat is not known
  assert.strictEqual(total(render(state([chat('Byggprojekt', { opus: 2, astra: 1 }), chat('Sidoprojekt'), chat('Frågor')], { astra: 1 }))), '7');
  assert.strictEqual(total(render(state([chat('Byggprojekt', { status: 'idle', busy: false, jobs: 2 })]))), '1');
  assert.strictEqual(total(render(state([]))), '0');
  assert.strictEqual(total(render(null)), '?');
  // the lowest box still has the number, the agent box's title and one row
  const low = render(state([chat('Byggprojekt', { opus: 1 })]), 1);
  assert.strictEqual(low.length, MIN_ROWS);
  assert.strictEqual(total(low), '2');
  assert.match(low[3], /Chatt 1 +Opus 1/);
});
