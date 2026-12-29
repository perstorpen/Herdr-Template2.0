'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { collect } = require('./collect');

function agent(pane, status, session, kind = 'claude') {
  return { pane_id: pane, tab_id: pane + '-tab', workspace_id: 'w', agent: kind,
    agent_status: status, agent_session: session && { value: session } };
}

function fixture(t, agents = [agent('a', 'idle', 's')]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'collect-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const snapshot = { agents, panes: [...agents],
    tabs: [{ tab_id: 'b-tab', label: 'Build' }], workspaces: [{ workspace_id: 'w', label: 'Work' }] };
  const options = { snapshot, claudeDir: root, codexRunsDir: root,
    paneProcess: () => ({ name: 'codex' }), claudePid: pane => pane === 'a' ? 11 : 22, processStartMs: pid => pid === 11 ? 100000 : 200000,
    chatShells: () => [] };
  function write(file, text) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    return target;
  }
  function meta(id, fields = {}, seconds = 100, base = 'projects/p/s') {
    const file = write(base + '/subagents/agent-' + id + '.meta.json',
      JSON.stringify({ model: 'inherit', toolUseId: id, ...fields }));
    fs.utimesSync(file, seconds, seconds);
  }
  return { snapshot, write, meta, run: overrides => collect({ ...options, ...overrides }) };
}

test('one busy Claude session across panes, with labels from the busy pane', t => {
  const { run, meta } = fixture(t, [agent('a', 'idle', 's'), agent('b', 'blocked', 's'),
    agent('c', 'idle', 's'), agent('e', 'done', 'unused')]);
  meta('running', { model: 'opus' });
  const result = run();
  assert.deepEqual(result.chats, [{ kind: 'claude', sessionId: 's', paneId: 'b', tabId: 'b-tab',
    tab: 'Build', workspaceId: 'w', workspace: 'Work', busy: true, status: 'blocked', opus: 1, otherClaude: 0, astra: 0, jobs: 0 }]);
});

test('idle chat retains every depth and model, excluding finished, stale and absent sessions', t => {
  const { run, meta, write } = fixture(t);
  write('projects/p/s.jsonl', assistant('claude-opus-5'));
  meta('inherited');
  meta('explicit', { model: 'claude-opus-4', spawnDepth: 3 }, 101, 'projects/q/s');
  meta('other', { model: 'sonnet', spawnDepth: 2, finished: false });
  meta('finished', { finished: true });
  meta('stale', {}, 99);
  meta('gone', {}, 120, 'projects/p/gone');
  const result = run();
  assert.equal(result.chats[0].busy, false);
  assert.deepEqual(result.totals, { chats: 1, opus: 2, otherClaude: 1, astra: 0, jobs: 0 });
  assert.deepEqual(run({ processStartMs: () => 102000 }).chats, []);
});

const user = content => JSON.stringify({ type: 'user', message: { content } }) + '\n';
const assistant = model => JSON.stringify({ type: 'assistant', message: { model } }) + '\n';
const result = id => user([{ type: 'tool_result', tool_use_id: id }]);
const notice = (id, status = 'completed') =>
  `<task-notification>\n<tool-use-id>${id}</tool-use-id>\n<status>${status}</status></task-notification>`;

test('only real results and terminal task notifications in the tail end helpers', t => {
  const { run, meta, write } = fixture(t);
  meta('fg');
  meta('bg', { requestShape: 'background' });
  const file = 'projects/p/s.jsonl';
  write(file, result('fg') + ' '.repeat(2 ** 21) + '\n' +
    user([{ type: 'text', tool_use_id: 'fg' }]) + result('bg') + user(notice('fg')) +
    user(notice('bg', 'running')) + user('example ' + notice('bg')) +
    JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: notice('bg') }] } }));
  assert.equal(run().totals.otherClaude, 2);
  write(file, result('fg') + result('bg'));
  assert.equal(run().totals.otherClaude, 1);
  write(file, result('fg') + user([{ type: 'text', text: notice('bg', 'failed') }]));
  assert.deepEqual(run().chats, []);
});

test('nested results and notifications are recorded in the parent agent transcript', t => {
  const { run, meta, write } = fixture(t);
  meta('child', { spawnDepth: 2 });
  meta('nested', { spawnDepth: 3, requestShape: 'background' });
  write('projects/p/s/subagents/agent-parent.jsonl', result('child') + user(notice('nested')));
  assert.deepEqual(run().chats, []);
});

test('newest assistant model overrides metadata and inherit follows the chat', t => {
  const { run, meta, write } = fixture(t);
  meta('own', { model: 'opus' });
  write('projects/p/s/subagents/agent-own.jsonl', assistant('opus') + assistant('sonnet'));
  assert.equal(run().totals.otherClaude, 1);
  meta('unknown', { model: undefined });
  write('projects/p/s/subagents/agent-unknown.jsonl', assistant('claude-opus-5'));
  assert.equal(run().totals.opus, 1);
  meta('inherit');
  write('projects/p/s.jsonl', assistant('opus') + assistant('fable'));
  assert.deepEqual(run().totals, { chats: 1, opus: 1, otherClaude: 2, astra: 0, jobs: 0 });
  write('projects/p/s.jsonl', assistant('opus'));
  assert.equal(run().totals.opus, 2);
});

test('busy Claude panes without sessions stay distinct', t => {
  const { run } = fixture(t, [agent('a', 'working'), agent('b', 'blocked'), agent('c', 'idle')]);
  assert.deepEqual(run().chats.map(c => [c.paneId, c.sessionId]), [['a', null], ['b', null]]);
});

test('personal Codex chats own their helpers', t => {
  const { run } = fixture(t, [agent('mine', 'idle', undefined, 'codex'), agent('helper', 'working', undefined, 'codex')]);
  const state = run({ codexState: { helper: { pane: 'helper', owner_pane: 'mine' } } });
  assert.equal(state.unowned.astra, 0);
  assert.deepEqual(state.chats.map(c => [c.paneId, c.astra]), [['mine', 1]]);
});

test('exec requires foreground Codex', t => {
  const { run, snapshot } = fixture(t, [agent('mine', 'working', undefined, 'codex')]);
  snapshot.panes.push({ pane_id: 'run' });
  const codexState = { helper: { mode: 'exec', pane: 'run', owner_pane: 'mine' } };
  const check = process => run({ codexState, paneProcess: () => process });
  assert.equal(check({ name: 'bash' }).totals.astra, 0);
  assert.equal(check({ name: 'node', command: 'node other.js codex' }).totals.astra, 0);
  assert.equal(check({ name: 'node', command: 'node /bin/codex exec' }).chats[0].astra, 1);
  assert.equal(check({ name: 'codex' }).unowned.astra, 0);
  assert.equal(check([{ name: 'bash' }, { name: 'node', argv: ['node', '/bin/codex.js'] }]).totals.astra, 1);
  assert.equal(check(null), null);
  assert.equal(run({ codexState, paneProcess: () => { throw Error('timeout'); } }), null);
});

test('exec needs a live pane, no exit and no stop, and can belong to either duplicate pane', t => {
  const { run, write, snapshot } = fixture(t, [agent('a', 'idle', 's'), agent('b', 'idle', 's')]);
  const codexState = {};
  for (const pane of ['one', 'two', 'stopped', 'done', 'gone', '_internal']) {
    if (pane !== 'gone') snapshot.panes.push({ pane_id: pane });
    codexState[pane] = { mode: 'exec', pane, owner_pane: pane === 'two' ? 'b' : 'a' };
  }
  codexState.stopped.stopped = true;
  write('done/exit', '0');
  const result = run({ codexState });
  assert.equal(result.chats[0].astra, 2);
  assert.deepEqual(result.unowned, { astra: 0, bySpace: {} });
  const denied = () => { throw Object.assign(Error('denied'), { code: 'EACCES' }); };
  assert.equal(run({ codexState, statMs: denied }), null);
  write('one/exit', '1');
  write('two/exit', '');
  assert.deepEqual(run({ codexState }).chats, []);
});

test('interactive helpers require busy Codex, missing owners count separately, personal windows stay chats', t => {
  const codex = (id, status) => agent(id, status, undefined, 'codex');
  const { run } = fixture(t, [agent('a', 'working', 's'), codex('i', 'working'),
    codex('j', 'blocked'), codex('k', 'idle'), codex('mine', 'blocked'), codex('quiet', 'idle'),
    codex('exec', 'working'), codex('stopped', 'working'), codex('owned', 'working')]);
  const result = run({ codexState: {
    i: { pane: 'i' }, j: { pane: 'j', owner_pane: 'gone' }, k: { pane: 'k' },
    owned: { pane: 'owned', owner_pane: 'a' }, wrong: { pane: 'a' }, gone: { pane: 'missing' },
    stopped: { pane: 'stopped', stopped: true }, exec: { pane: 'exec', mode: 'exec', stopped: true }, '_lead:project': { pane: 'mine' },
  } });
  assert.deepEqual(result.chats.map(c => [c.kind, c.paneId, c.busy, c.astra]),
    [['claude', 'a', true, 1], ['codex', 'mine', true, 0], ['codex', 'exec', true, 0], ['codex', 'stopped', true, 0]]);
  assert.deepEqual(result.unowned, { astra: 2, bySpace: { w: 2 } });
  assert.deepEqual(result.totals, { chats: 4, opus: 0, otherClaude: 0, astra: 3, jobs: 0 });
});

test('unavailable snapshot is unknown, failed reads and process lookups are unknown', t => {
  assert.equal(collect(), null);
  assert.equal(collect({ snapshot: null }), null);
  const { run, write, meta } = fixture(t, [agent('a', 'working', 's')]);
  assert.equal(run().totals.chats, 1);
  write('projects/p/s/subagents/bad.meta.json', '{');
  meta('good', { model: 'opus' });
  assert.equal(run().totals.opus, 1);
  for (const key of ['claudePid', 'processStartMs', 'readText', 'listDir', 'statMs']) {
    const result = run({ [key]: () => { throw Error('unavailable'); } });
    assert.equal(result, null, key);
  }
  assert.equal(run({ claudePid: () => null }), null);
});

test('missing state is empty but malformed state is unknown', t => {
  const { run } = fixture(t);
  assert.deepEqual(run().chats, []);
  for (const codexState of [null, '{', [], 42]) assert.equal(run({ codexState }), null);
});

test('unreadable chat or subagent transcripts make counts unknown', t => {
  const { run, meta, write } = fixture(t);
  meta('live');
  for (const file of ['projects/p/s.jsonl', 'projects/p/s/subagents/agent-live.jsonl']) {
    const target = write(file, '');
    assert.equal(run({ readText(name, encoding) {
      if (name === target) throw Error('denied');
      return fs.readFileSync(name, encoding);
    } }), null);
  }
});

test('a pane where codex runs beside its node starter counts as Codex', t => {
  const { run, snapshot } = fixture(t);
  snapshot.panes.push({ pane_id: 'x' });
  const codexState = { live: { mode: 'exec', pane: 'x', owner_pane: 'a' } };
  const result = run({ codexState, paneProcess: () => [{ name: 'node', pid: 1 }, { name: 'codex', pid: 2 }] });
  assert.equal(result.totals.astra, 1);
  assert.equal(run({ codexState, paneProcess: () => [{ name: 'bash', pid: 3 }] }).totals.astra, 0, 'back at its shell: a dead run');
});

const shell = command => `/bin/bash -c source /home/u/.claude/shell-snapshots/snapshot-bash-1.sh 2>/dev/null || true && eval '${command}'`;

test('an idle chat whose commands still run is active, one working already is not counted twice', t => {
  const { run } = fixture(t, [agent('a', 'idle', 's'), agent('b', 'idle', 't'), agent('c', 'working', 'u')]);
  const shells = { 11: [shell('tools/server.sh prepare'), shell('sleep 20'), 'node /some/mcp-server.js',
    shell('codex-agent run fix @brief.md'), shell('cd /tmp && codex-agent run fix @brief.md')], 22: [shell('npm test')] };
  const state = run({ claudePid: pane => ({ a: 11, b: 33, c: 22 })[pane], chatShells: pid => shells[pid] ?? [] });
  assert.deepEqual(state.chats.map(c => [c.paneId, c.busy, c.jobs]), [['a', false, 2], ['c', true, 0]]);
  assert.equal(state.totals.jobs, 2);
});

test('a pane whose commands cannot be read has none, and the rest of the box stays', t => {
  const { run } = fixture(t, [agent('a', 'idle', 's'), agent('c', 'working', 'u')]);
  assert.deepEqual(run({ chatShells: () => { throw Error('gone'); } }).chats.map(c => c.paneId), ['c']);
  assert.deepEqual(run({ claudePid: () => null }).chats.map(c => c.paneId), ['c']);
});

test('the children of a real process are read from /proc', t => {
  const { claudeShells } = require('./collect');
  const { spawn } = require('node:child_process');
  const child = spawn('sleep', ['5']);
  t.after(() => child.kill());
  assert.ok(claudeShells(process.pid).some(command => command === 'sleep 5'));
});

test('jobs need a pane but no session ID, and mentioning a helper does not launch one', t => {
  const { run } = fixture(t, [agent('a', 'idle')]);
  const result = run({ chatShells: () => [shell('echo codex-agent run && sleep 20'), shell('/bin/codex-agent run fix @brief.md')] });
  assert.equal(result.totals.jobs, 1);
  assert.equal(result.chats[0].jobs, 1);
});

test('other children mentioning the snapshot directory are not jobs', t => {
  const { run } = fixture(t);
  const result = run({ chatShells: () => ['node mcp.js --dir /tmp/shell-snapshots/', 'bash -c ls /tmp/shell-snapshots/'] });
  assert.deepEqual(result.chats, []);
});

test('each chat says which space it is in, and a helper without a known chat counts in its own pane\'s space', t => {
  const { run, snapshot } = fixture(t, [agent('a', 'working', 's'), { ...agent('b', 'working', 'u'), workspace_id: 'v' }]);
  snapshot.workspaces.push({ workspace_id: 'v', label: 'Other' });
  snapshot.panes.push({ pane_id: 'x', workspace_id: 'v' }, { pane_id: 'y', workspace_id: 'w' });
  const codexState = { x: { mode: 'exec', pane: 'x', owner_pane: 'gone' }, y: { mode: 'exec', pane: 'y', owner_pane: 'b' } };
  const state = run({ codexState });
  assert.deepEqual(state.chats.map(c => [c.workspaceId, c.workspace, c.astra]), [['w', 'Work', 0], ['v', 'Other', 1]]);
  assert.deepEqual(state.unowned, { astra: 1, bySpace: { v: 1 } });
  assert.equal(state.totals.astra, 2);
});
