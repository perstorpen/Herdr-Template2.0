'use strict';
// Runs the real chats.js against a throwaway home and a stand-in for gh that keeps the "release" in a folder, so nothing
// reaches GitHub and the user's own chats are untouched.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'chats.js');
const DIRS = [];
process.on('exit', () => DIRS.forEach(dir => fs.rmSync(dir, { recursive: true, force: true })));

// A gh that answers the calls chats.js makes. The repository and its release live in <state>.
const FAKE_GH = `#!/usr/bin/env node
const fs = require('fs'); const path = require('path');
const state = process.env.FAKE_GH_STATE; const a = process.argv.slice(2);
const log = (...x) => fs.appendFileSync(path.join(state, 'calls.log'), a.join(' ') + '\\n');
const out = s => process.stdout.write(s); const err = (s, c = 1) => { process.stderr.write(s + '\\n'); process.exit(c); };
const rels = path.join(state, 'releases'); const repo = path.join(state, 'repo.json');
const rel = () => path.join(rels, a[2]);
const opt = name => a[a.indexOf(name) + 1];
log();
if (fs.existsSync(path.join(state, 'logged-out')) && !(a[0] === 'auth')) err('not logged in');
if (a[0] === 'auth') { if (fs.existsSync(path.join(state, 'logged-out'))) err('You are not logged into any GitHub hosts'); out('ok'); }
else if (a[0] === 'api') out('chefen\\n');
else if (a[0] === 'repo' && a[1] === 'view') { if (!fs.existsSync(repo)) err('GraphQL: Could not resolve to a Repository'); out(fs.readFileSync(repo, 'utf8')); }
else if (a[0] === 'repo' && a[1] === 'create') fs.writeFileSync(repo, JSON.stringify({ visibility: a.includes('--private') ? 'PRIVATE' : 'PUBLIC', name: a[2] }));
else if (a[0] === 'release' && a[1] === 'list') out(JSON.stringify(fs.existsSync(rels) ? fs.readdirSync(rels).map(tagName => ({ tagName })) : []));
else if (a[0] === 'release' && a[1] === 'view') {
  if (!fs.existsSync(rel())) err('release not found');
  out(JSON.stringify({ assets: fs.readdirSync(rel()).filter(n => n !== '.title').map(name => ({ name, id: String(fs.statSync(path.join(rel(), name)).mtimeMs) + ':' + fs.statSync(path.join(rel(), name)).size })) }));
} else if (a[0] === 'release' && a[1] === 'create') { if (a[2].startsWith('-')) err('bad tag'); fs.mkdirSync(rel(), { recursive: true }); fs.writeFileSync(path.join(rel(), '.title'), opt('--title')); }
else if (a[0] === 'release' && a[1] === 'upload') { if (!fs.existsSync(rel())) err('release not found'); for (const f of a.slice(3)) { if (f.startsWith('--')) break; fs.copyFileSync(f, path.join(rel(), path.basename(f))); } }
else if (a[0] === 'release' && a[1] === 'download') fs.copyFileSync(path.join(rel(), opt('--pattern')), path.join(opt('--dir'), opt('--pattern')));
else err('unknown call ' + a.join(' '));
`;

function sandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'chats-test-'));
  DIRS.push(root);
  const home = path.join(root, 'home', 'chefen');
  const gh = path.join(root, 'gh');
  const state = path.join(root, 'gh-state');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(state);
  fs.writeFileSync(gh, FAKE_GH, { mode: 0o755 });
  return { root, home, state, projects: path.join(home, '.claude', 'projects'), data: path.join(home, '.claude', 'herdr-template'), gh };
}

function run(box, args, input) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    input: input === undefined ? '' : JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, HOME: box.home, CHATS_GH: box.gh, FAKE_GH_STATE: box.state, HERDR_TEMPLATE_DATA: box.data, CLAUDE_PROJECTS: box.projects },
  });
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout;
}

const folderOf = (box, sub) => (sub === null ? box.home : path.join(box.home, sub)).replace(/[^a-zA-Z0-9]/g, '-');

function chat(box, sub, id, lines, cwd = sub === null ? box.home : path.join(box.home, sub)) {
  lines = lines.map(l => ({ cwd, ...l }));
  const dir = path.join(box.projects, folderOf(box, sub));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${id}.jsonl`), lines.map(l => JSON.stringify(l)).join('\n') + '\n');
  return path.join(dir, `${id}.jsonl`);
}

// Every saved chat as <release>/<file>, and each release's title.
const relDir = box => path.join(box.state, 'releases');
const released = box => (fs.existsSync(relDir(box)) ? fs.readdirSync(relDir(box)).flatMap(tag => fs.readdirSync(path.join(relDir(box), tag))
  .filter(n => n !== '.title').map(n => `${tag}/${n}`)).sort() : []);
const titleOf = (box, tag) => fs.readFileSync(path.join(relDir(box), tag, '.title'), 'utf8');
const packedOf = (box, name) => zlib.gunzipSync(fs.readFileSync(path.join(relDir(box), name)));
const calls = box => fs.readFileSync(path.join(box.state, 'calls.log'), 'utf8');

test('spara chattar makes a private repository with a release per project, titled with its folder', () => {
  const box = sandbox();
  const file = chat(box, 'projekt/mitt', 'aaaa-1111', [{ n: 1 }, { n: 2 }]);
  chat(box, 'projekt/mitt', 'dddd-4444', [{ n: 1 }]);
  chat(box, null, 'bbbb-2222', [{ n: 1 }]);
  const answer = JSON.parse(run(box, ['hook'], { prompt: 'spara chattar' }));
  assert.strictEqual(answer.continue, false);
  assert.match(answer.stopReason, /Sparade 3 chattar i 2 projekt på GitHub \(chefen\/claude-chattar, under Releases\)/);
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(box.state, 'repo.json'), 'utf8')).visibility, 'PRIVATE');
  assert.deepStrictEqual(released(box), ['_hem/bbbb-2222.jsonl.gz', 'projekt-mitt/aaaa-1111.jsonl.gz', 'projekt-mitt/dddd-4444.jsonl.gz']);
  assert.strictEqual(titleOf(box, 'projekt-mitt'), '~/projekt/mitt');
  assert.strictEqual(titleOf(box, '_hem'), '~');
  assert.deepStrictEqual(packedOf(box, 'projekt-mitt/aaaa-1111.jsonl.gz'), fs.readFileSync(file));
});

test('a second save sends only the chat that grew, and never an unfinished last line', () => {
  const box = sandbox();
  const file = chat(box, 'mitt-projekt', 'aaaa-1111', [{ n: 1 }]);
  chat(box, 'mitt-projekt', 'cccc-3333', [{ n: 1 }]);
  run(box, ['save']);
  fs.appendFileSync(file, `${JSON.stringify({ n: 2 })}\n{"half":`);
  const out = run(box, ['save']);
  assert.match(out, /Sparade 1 chatt i 1 projekt på GitHub.*Alla 2 är nu sparade/);
  const packed = packedOf(box, 'mitt-projekt/aaaa-1111.jsonl.gz').toString().split('\n').filter(Boolean).map(l => JSON.parse(l).n);
  assert.deepStrictEqual(packed, [1, 2]);
  assert.match(run(box, ['save']), /Alla 2 chattar var redan sparade/);
});

test('hämta chattar puts the chats back on a new computer, where /resume finds them', () => {
  const box = sandbox();
  const file = chat(box, 'mitt-projekt', 'aaaa-1111', [{ n: 1 }, { n: 2 }]);
  run(box, ['save']);
  const before = fs.readFileSync(file);
  fs.rmSync(box.projects, { recursive: true });
  fs.rmSync(box.data, { recursive: true });
  const answer = JSON.parse(run(box, ['hook'], { prompt: 'Hämta chattarna' }));
  assert.match(answer.stopReason, /Hämtade 1 chatt från GitHub/);
  assert.deepStrictEqual(fs.readFileSync(file), before);
  assert.match(run(box, ['save']), /Alla 1 chatt var redan sparade|Alla 1 chatt/);
  assert.match(run(box, ['fetch']), /hade redan alla chattar/);
});

test('fetching adds only the lines this computer lacks', () => {
  const box = sandbox();
  const file = chat(box, 'mitt-projekt', 'aaaa-1111', [{ n: 1 }, { n: 2 }]);
  run(box, ['save']);
  const [first, second] = fs.readFileSync(file, 'utf8').split('\n');
  fs.writeFileSync(file, `${first}\n`);
  run(box, ['fetch']);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), `${first}\n${second}\n`);
});

test('a chat holding something like a key is not sent, and the user is told', () => {
  const box = sandbox();
  chat(box, 'mitt-projekt', 'aaaa-1111', [{ text: `token ghp_${'a'.repeat(36)}` }]);
  chat(box, 'mitt-projekt', 'bbbb-2222', [{ text: 'we talked about keys and passwords' }]);
  const out = run(box, ['save']);
  assert.match(out, /Sparade 1 chatt/);
  assert.match(out, /1 chatt sparades inte.*aaaa-1111/);
  assert.deepStrictEqual(released(box), ['mitt-projekt/bbbb-2222.jsonl.gz']);
});

test('a repository that is not private gets nothing', () => {
  const box = sandbox();
  chat(box, 'mitt-projekt', 'aaaa-1111', [{ n: 1 }]);
  fs.writeFileSync(path.join(box.state, 'repo.json'), JSON.stringify({ visibility: 'PUBLIC' }));
  assert.match(run(box, ['save']), /kunde inte sparas: chefen\/claude-chattar är inte privat/);
  assert.deepStrictEqual(released(box), []);
});

test('not logged in to GitHub: told how, and nothing is tried', () => {
  const box = sandbox();
  chat(box, 'mitt-projekt', 'aaaa-1111', [{ n: 1 }]);
  fs.writeFileSync(path.join(box.state, 'logged-out'), '');
  assert.match(run(box, ['save']), /inte inloggad på GitHub.*gh auth login/);
  assert.doesNotMatch(calls(box), /release|repo create/);
});

test('the Stop hook starts a save at most once every 20 minutes and makes no chat wait', async () => {
  const box = sandbox();
  chat(box, 'mitt-projekt', 'aaaa-1111', [{ n: 1 }]);
  const started = Date.now();
  assert.strictEqual(run(box, ['auto'], { session_id: 'x' }), '');
  assert.ok(Date.now() - started < 5000);
  for (let i = 0; i < 50 && released(box).length === 0; i += 1) await new Promise(r => setTimeout(r, 100));
  assert.deepStrictEqual(released(box), ['mitt-projekt/aaaa-1111.jsonl.gz']);
  const tried = JSON.parse(fs.readFileSync(path.join(box.data, 'chats-state.json'), 'utf8')).tried;
  chat(box, 'mitt-projekt', 'bbbb-2222', [{ n: 1 }]);
  run(box, ['auto'], {});
  await new Promise(r => setTimeout(r, 500));
  assert.strictEqual(released(box).length, 1, 'too soon for another');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(box.data, 'chats-state.json'), 'utf8')).tried, tried);
});

test('other messages are left to the chat', () => {
  const box = sandbox();
  for (const prompt of ['spara chattarna i en mapp åt mig och förklara', 'info', 'hämta', 'kan du spara chattar?']) {
    assert.strictEqual(run(box, ['hook'], { prompt }), '');
  }
});

test('names map both ways, never start with a dash, and a strange name is never written', () => {
  const { tagOf, liveFileFor, HOME_PREFIX } = require('./chats.js');
  const home = HOME_PREFIX.slice(0, -1);
  for (const folder of [`${HOME_PREFIX}projekt-mitt`, home, '-mnt-c-Users-chef-kod', `${HOME_PREFIX}-claude`]) {
    const tag = tagOf(folder);
    assert.doesNotMatch(tag, /^-/);
    assert.strictEqual(liveFileFor(tag, 'abc-123.jsonl.gz'), path.join(require('os').homedir(), '.claude', 'projects', folder, 'abc-123.jsonl'));
  }
  assert.strictEqual(liveFileFor('../x', 'a.jsonl.gz'), null);
  assert.strictEqual(liveFileFor('ok', '../evil.jsonl.gz'), null);
  assert.strictEqual(liveFileFor('ok', 'notes.txt'), null);
});
