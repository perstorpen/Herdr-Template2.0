'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');
const fs = require('node:fs');
const { load, save, hasConversation, leadArgs, uiText, NAME, execCommand, REPORT_SCHEMA, readReport, shouldResume } = require('./codex-agent');

const plain = text => text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');

test('the Codex window starts in its folder with automatic review, and resumes a conversation there', () => {
  const first = leadArgs('/p', false);
  assert.deepStrictEqual(first.slice(0, 3), ['-C', '/p', '--approve-for-me']);
  assert.ok(!first.includes('resume'));
  assert.deepStrictEqual(leadArgs('/p', true).slice(0, 2), ['resume', '--last']);
});

test('there is a conversation to resume only when someone wrote in the Codex window in that very folder', t => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'codex-sessions-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const day = path.join(root, '2026', '12', '22');
  const log = (name, payload) => fs.writeFileSync(path.join(day, `rollout-${name}.jsonl`),
    JSON.stringify({ type: 'session_meta', payload }) + '\n{"type":"event_msg"}\n');
  assert.strictEqual(hasConversation('/p', path.join(root, 'none')), false, 'Codex has never run');
  fs.mkdirSync(day, { recursive: true });
  assert.strictEqual(hasConversation('/p', root), false, 'no logs');
  log('a', { cwd: '/p', source: 'exec' });
  log('b', { cwd: '/p/sub', source: 'cli' });
  log('c', { cwd: '/p', source: { subagent: 'review' } });
  fs.writeFileSync(path.join(day, 'rollout-d.jsonl'), '{"type":"session_me');
  fs.writeFileSync(path.join(day, 'rollout-e.jsonl'), '');
  assert.strictEqual(hasConversation('/p', root), false, 'helpers, other folders and broken logs do not count');
  log('0', { base_instructions: 'å'.repeat(600000), cwd: '/p', source: 'cli' });
  assert.strictEqual(hasConversation('/p', root), true, 'found behind the others, in a long first line');
});

test('the tab says what the Codex window and the helpers do, in Swedish', () => {
  const none = plain(uiText({ '_lead:/p': 'x' }, []));
  assert.match(none, /Ditt Codex-fönster.*startar/);
  assert.match(none, /Inga Codex-hjälpare/);
  const some = plain(uiText({ fix: { dir: '/w/fix' }, gone: { dir: '/w/gone' } }, [
    { name: 'codex', agent_status: 'working' }, { name: 'fix', agent_status: 'idle' },
  ]));
  assert.match(some, /Ditt Codex-fönster.*jobbar/);
  assert.match(some, /fix\s+väntar på uppgift/);
  assert.match(some, /gone\s+avslutad/);
  assert.doesNotMatch(some, /_lead/);
});

test('a helper name is what herdr accepts', () => {
  for (const ok of ['fix', 'astra-1', 'a_b']) assert.ok(NAME.test(ok), ok);
  for (const bad of ['', '1a', 'Fix', 'a b', 'x'.repeat(33)]) assert.ok(!NAME.test(bad), bad);
});

// Capture output in files so the CLI also works in sandboxes that restrict socket pairs.
function cli(args, env) {
  const dir = fs.mkdtempSync(path.join(__dirname, '.cli-'));
  const out = path.join(dir, 'stdout');
  const err = path.join(dir, 'stderr');
  const stdio = ['ignore', fs.openSync(out, 'w'), fs.openSync(err, 'w')];
  try {
    const child = spawnSync(process.execPath, [path.join(__dirname, 'codex-agent'), ...args], { env, stdio, timeout: 5000 });
    if (child.error) throw child.error;
    return { status: child.status, stdout: fs.readFileSync(out, 'utf8'), stderr: fs.readFileSync(err, 'utf8') };
  } finally {
    fs.closeSync(stdio[1]);
    fs.closeSync(stdio[2]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('without a command it prints its commands, and outside herdr it says so', () => {
  const help = cli([], {});
  assert.strictEqual(help.status, 0);
  assert.match(help.stdout, /codex-agent ui/);
  assert.match(help.stdout, /codex-agent run/);
  const outside = cli(['lead'], {});
  assert.strictEqual(outside.status, 1);
  assert.match(outside.stderr, /herdr/);
});

const sample = {
  status: 'done', summary: 'ändrat',
  changed: [{ file: 'a', what: 'b' }], checks: [{ command: 'c', result: 'd' }],
  not_verified: [], questions: ['ok?'],
};

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(__dirname, '.run-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('exec reads stdin in the worktree and resumes only in that folder', () => {
  const files = { dir: '/my tree', schema: '/s', report: '/r', prompt: "/it's here", exitFile: '/e' };
  const end = " --skip-git-repo-check --output-schema '/s' -o '/r' - < '/it'\\''s here'; echo $? > '/e'";
  assert.strictEqual(execCommand(files), "cd '/my tree' && codex exec -C '/my tree' -s workspace-write" + end);
  assert.strictEqual(execCommand({ ...files, resume: true }), "cd '/my tree' && codex exec resume --last -c 'sandbox_mode=\"workspace-write\"'" + end);
});

test('the report requires every field and rejects extras at every object level', () => {
  function strict(schema, keys) {
    assert.strictEqual(schema.type, 'object');
    assert.strictEqual(schema.additionalProperties, false);
    assert.deepStrictEqual(Object.keys(schema.properties).sort(), keys);
    assert.deepStrictEqual([...schema.required].sort(), keys);
  }
  strict(REPORT_SCHEMA, ['changed', 'checks', 'not_verified', 'questions', 'status', 'summary']);
  const p = REPORT_SCHEMA.properties;
  assert.deepStrictEqual(p.status, { type: 'string', enum: ['done', 'partly', 'blocked'] });
  assert.strictEqual(p.summary.type, 'string');
  for (const key of ['changed', 'checks', 'not_verified', 'questions']) assert.strictEqual(p[key].type, 'array');
  strict(p.changed.items, ['file', 'what']);
  strict(p.checks.items, ['command', 'result']);
  for (const item of [p.not_verified.items, p.questions.items, ...Object.values(p.changed.items.properties),
    ...Object.values(p.checks.items.properties)]) assert.strictEqual(item.type, 'string');
});

test('readReport accepts a complete report and rejects missing, broken or mismatched reports', t => {
  const file = path.join(scratch(t), 'report.json');
  assert.strictEqual(readReport(file), null);
  fs.writeFileSync(file, JSON.stringify(sample));
  assert.deepStrictEqual(readReport(file), sample);
  for (const bad of ['{', '{}', JSON.stringify({ ...sample, status: 'ok' }),
    JSON.stringify({ ...sample, changed: [{ ...sample.changed[0], extra: true }] })]) {
    fs.writeFileSync(file, bad);
    assert.strictEqual(readReport(file), null);
  }
});

test('two writers with stale snapshots keep each other’s keys', t => {
  const file = path.join(scratch(t), 'state.json');
  const a = load(file);
  const b = load(file);
  a.first = { pane: 'a' };
  b.second = { pane: 'b' };
  save('first', a.first, file);
  save('second', b.second, file);
  assert.deepStrictEqual(load(file), { ...a, ...b });
  save('first', undefined, file);
  assert.deepStrictEqual(load(file), b);
  assert.ok(!fs.existsSync(file + '.lock'));
});

test('a lock left by a process that died while saving does not stop the next save', t => {
  const file = path.join(scratch(t), 'state.json');
  fs.writeFileSync(file + '.lock', '');
  const old = new Date(Date.now() - 60000);
  fs.utimesSync(file + '.lock', old, old);
  save('a', { pane: 'a' }, file);
  assert.deepStrictEqual(load(file), { a: { pane: 'a' } });
  assert.ok(!fs.existsSync(file + '.lock'));
});

test('run only resumes a live helper in the requested repository', () => {
  const helper = { mode: 'exec', repo: '/old project' };
  assert.ok(shouldResume('fix', helper, helper.repo));
  assert.throws(() => shouldResume('fix', helper, '/new'), /fix hör till mappen \/old project/);
  assert.throws(() => shouldResume('fix', { ...helper, stopped: true }, helper.repo), /clean fix/);
});

test('run refuses interactive helpers and points to ask', () => {
  assert.strictEqual(shouldResume('fix', undefined), false);
  assert.strictEqual(shouldResume('fix', { mode: 'exec' }), true);
  assert.throws(() => shouldResume('fix', { pane: 'p' }), /Använd codex-agent ask fix/);
});

function fixture(t) {
  const home = scratch(t);
  const files = path.join(home, 'codex-runs', 'fix');
  const env = { HOME: home, PATH: home, HERDR_TEMPLATE_DATA: home, HERDR_ENV: '1', HERDR_WORKSPACE_ID: 'ws',
    FILES: files, CODE: '0', REPORT: JSON.stringify(sample) };
  const call = (...args) => cli(args, env);
  fs.writeFileSync(path.join(home, 'git'), '#!/bin/sh\necho "$HOME"\n', { mode: 0o700 });
  fs.writeFileSync(path.join(home, 'herdr'), `#!/bin/sh
case "$1 $2" in
  "tab list") echo '{"result":{"tabs":[{"label":"Codex","tab_id":"t"}]}}' ;;
  "tab create") echo '{"result":{"tab":{"tab_id":"t"},"root_pane":{"pane_id":"root"}}}' ;;
  "pane list") echo '{"result":{"panes":[{"tab_id":"t","pane_id":"root"}]}}' ;;
  "pane split") echo '{"result":{"pane":{"pane_id":"p"}}}' ;;
  "pane wait-output") ;;
  "pane run")
    if [ "$3" = root ]; then printf '%s' "$4" > "$HOME/ui"; exit 0; fi
    [ "$3" = p ] && [ ! -e "$FILES/exit" ] && [ ! -e "$FILES/report.json" ] || exit 1
    echo "$4" > "$HOME/command"
    if [ "$REPORT" = fail ]; then echo "rutan saknas" >&2; exit 1; fi
    if [ "$CHECK_BASE" = yes ]; then
      git -C "$HOME/codex-worktrees/fix" show HEAD:new.txt > "$HOME/before" || exit 1
    fi
    [ "$REPORT" = timeout ] && exit 0
    echo "$REPORT" > "$FILES/report.json"
    echo "$CODE" > "$FILES/exit" ;;
  "pane read") [ "$3 $6 $7" = "p --lines 80" ] && echo skärm ;;
  "pane send-keys"|"pane close") echo "$*" >> "$HOME/stop" ;;
  *) exit 1 ;;
esac
`, { mode: 0o700 });
  return { home, files, env, call };
}

test('a fresh tab quotes the folder and environment in the UI command', t => {
  const { home, env, call } = fixture(t);
  env.CODEX_TAB = "team's tab";
  env.HERDR_TEMPLATE_DATA = path.join(home, "team's data");
  env.FILES = path.join(env.HERDR_TEMPLATE_DATA, 'codex-runs', 'fix');
  const result = call('run', 'fix', 'task', '--repo', "/lead's folder");
  assert.strictEqual(result.status, 0, result.stderr);
  const ui = fs.readFileSync(path.join(home, 'ui'), 'utf8');
  assert.ok(ui.startsWith("cd '/lead'\\''s folder' && CODEX_TAB='team'\\''s tab' "), ui);
  assert.ok(ui.includes("/team'\\''s data' exec "), ui);
});

test('run uses a shell pane, replaces stale results, falls back to read and times out', t => {
  const { home, files, env, call } = fixture(t);
  const task = "do 'this'\n$(false)";
  fs.writeFileSync(path.join(home, 'task'), task);
  const first = call('run', 'fix', '@' + path.join(home, 'task'), '--repo', home);
  assert.strictEqual(first.status, 0, first.stderr);
  assert.strictEqual(first.stdout, `--- fix: klar (exit 0) ---\n${JSON.stringify(sample, null, 2)}\n`);
  assert.strictEqual(fs.readFileSync(path.join(files, 'prompt.txt'), 'utf8'), task);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(files, 'schema.json'))), REPORT_SCHEMA);
  const command = () => fs.readFileSync(path.join(home, 'command'), 'utf8');
  assert.match(command(), /codex exec -C /);
  assert.doesNotMatch(command(), /false/);
  assert.match(call('list').stdout, /fix\tklar/);
  assert.match(call('run', 'fix', 'again', '--with-changes').stderr, /första gången/);
  env.CODE = '4';
  const failed = call('run', 'fix', 'again');
  assert.strictEqual(failed.status, 1);
  assert.match(failed.stdout, /exit 4.*"summary": "ändrat"/s);
  env.CODE = '0';
  env.REPORT = '{}';
  const next = call('run', 'fix', 'again');
  assert.strictEqual(next.status, 1);
  assert.strictEqual(next.stdout.trim(), 'skärm');
  assert.match(command(), /exec resume --last /);
  env.REPORT = 'timeout';
  const late = call('run', 'fix', 'again', '--timeout', '0');
  assert.strictEqual(late.status, 3);
  assert.match(late.stderr, /tiden gick ut för fix/);
  assert.match(call('list').stdout, /fix\tkör/);
  // a new task while the last one still runs would be typed into it: refused
  const busy = call('run', 'fix', 'more');
  assert.strictEqual(busy.status, 1);
  assert.match(busy.stderr, /fix kör fortfarande/);
  assert.strictEqual(call('stop', 'fix').status, 0);
  assert.strictEqual(fs.readFileSync(path.join(home, 'stop'), 'utf8'), 'pane send-keys p ctrl+c\npane close p\n');
  assert.strictEqual(fs.readFileSync(path.join(files, 'exit'), 'utf8'), 'stopped');
  assert.match(call('list').stdout, /fix\tstoppad/);
  assert.match(call('run', 'fix', 'more').stderr, /clean fix/);
  assert.strictEqual(call('clean', 'fix').status, 0);
  assert.ok(!fs.existsSync(files));
  assert.match(call('list').stdout, /inga Codex/);
});

test('a failed creation saves no brief and a failed pane command ends the wait', t => {
  const { home, files, env, call } = fixture(t);
  const dir = path.join(home, 'codex-worktrees', 'fix');
  fs.mkdirSync(dir, { recursive: true });
  assert.match(call('run', 'fix', 'secret').stderr, /finns redan/);
  assert.ok(!fs.existsSync(files));
  fs.rmdirSync(dir);
  env.REPORT = 'fail';
  const failed = call('run', 'fix', 'again');
  assert.strictEqual(failed.status, 1);
  assert.match(failed.stderr, /rutan saknas/);
  assert.match(call('list').stdout, /fix\tklar/);
  assert.strictEqual(call('stop', 'fix').status, 0);
  assert.strictEqual(fs.readFileSync(path.join(files, 'exit'), 'utf8').trim(), '1');
});

test('--with-changes commits only the lead’s inputs before the pane runs', t => {
  const { home, env, call } = fixture(t);
  fs.unlinkSync(path.join(home, 'git'));
  env.PATH = home + path.delimiter + process.env.PATH;
  env.CHECK_BASE = 'yes';
  const repo = path.join(home, "lead's repo");
  const dir = path.join(home, 'codex-worktrees', 'fix');
  fs.mkdirSync(repo);
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const write = (file, data) => fs.writeFileSync(path.join(repo, file), data);
  git(repo, 'init', '-q');
  write('.gitignore', 'ignored\n');
  write('tracked', 'old');
  write('binary', Buffer.from([0, 1]));
  git(repo, 'add', '.');
  git(repo, '-c', 'user.name=test', '-c', 'user.email=test@localhost', 'commit', '-qm', 'initial');
  const head = git(repo, 'rev-parse', 'HEAD');
  write('tracked', 'edited');
  git(repo, 'add', 'tracked');
  write('binary', Buffer.from([0, 2]));
  write('new.txt', 'before');
  write('ignored', 'private');
  fs.mkdirSync(path.join(repo, 'nested'));
  write("nested/a b's", 'more');
  const start = () => call('run', 'fix', 'build', '--repo', repo, '--with-changes');
  const first = start();
  assert.strictEqual(first.status, 0, first.stderr);
  assert.strictEqual(fs.readFileSync(path.join(home, 'before'), 'utf8'), 'before');
  assert.strictEqual(git(dir, 'log', '-1', '--format=%s'), "the lead's uncommitted work");
  assert.strictEqual(git(dir, 'rev-parse', 'HEAD^'), head);
  assert.strictEqual(git(repo, 'rev-parse', 'HEAD'), head);
  assert.strictEqual(git(dir, 'show', 'HEAD:tracked'), 'edited');
  assert.deepStrictEqual(fs.readFileSync(path.join(dir, 'binary')), Buffer.from([0, 2]));
  assert.strictEqual(git(dir, 'show', "HEAD:nested/a b's"), 'more');
  assert.ok(!fs.existsSync(path.join(dir, 'ignored')));
  assert.strictEqual(call('diff', 'fix').stdout, '');
  fs.writeFileSync(path.join(dir, 'new.txt'), 'after');
  const diff = call('diff', 'fix');
  assert.strictEqual(diff.status, 0, diff.stderr);
  assert.match(diff.stdout, /-before.*\+after/s);
  assert.doesNotMatch(diff.stdout, /tracked|binary|nested/);
  assert.strictEqual(call('stop', 'fix').status, 0);
  assert.strictEqual(call('clean', 'fix').status, 0);
  assert.ok(!fs.existsSync(dir));
  git(repo, 'add', '-A');
  git(repo, '-c', 'user.name=test', '-c', 'user.email=test@localhost', 'commit', '-qm', 'clean');
  const second = start();
  assert.strictEqual(second.status, 0, second.stderr);
  assert.strictEqual(git(dir, 'rev-parse', 'HEAD'), git(repo, 'rev-parse', 'HEAD'));
});

test('under 10 % left of the 5-hour limit, start, ask and run are refused before anything is made', () => {
  const { limitRefusal } = require('./codex-agent');
  const now = Date.parse('2026-12-21T15:30:00Z');
  const reset = now + 3 * 3600 * 1000;
  assert.strictEqual(limitRefusal(null, now), null);
  assert.strictEqual(limitRefusal({ five: { used: 90, resetsAt: reset } }, now), null);
  assert.match(limitRefusal({ five: { used: 98, resetsAt: reset } }, now), /bara 2 % kvar \(nollställs 19:30\)/);
  assert.match(limitRefusal({ five: { used: 98, resetsAt: null } }, now), /bara 2 % kvar/);
  assert.strictEqual(limitRefusal({ five: { used: 100, resetsAt: now - 1000 } }, now), null, 'a window whose reset passed has started over');

  const root = fs.mkdtempSync(path.join(require('os').tmpdir(), 'limit-'));
  const day = path.join(root, '2026', '12', '21');
  fs.mkdirSync(day, { recursive: true });
  const resetsAt = Math.floor(Date.now() / 1000) + 3600;
  fs.writeFileSync(path.join(day, 'rollout-x.jsonl'), `${JSON.stringify({ timestamp: new Date().toISOString(), payload: { type: 'token_count',
    rate_limits: { limit_id: 'codex', primary: { used_percent: 98, resets_at: resetsAt }, secondary: { used_percent: 40, resets_at: resetsAt + 86400 } } } })}\n`);
  for (const args of [['start', 'x'], ['ask', 'x', 'hej'], ['run', 'x', 'hej']]) {
    const out = cli(args, { ...process.env, CODEX_SESSIONS_DIR: root, HERDR_ENV: '', HERDR_PANE_ID: '' });
    assert.strictEqual(out.status, 1, args[0]);
    assert.match(out.stderr, /5-timmarsgräns har bara 2 % kvar/, args[0]);
  }
  fs.rmSync(root, { recursive: true, force: true });
});
