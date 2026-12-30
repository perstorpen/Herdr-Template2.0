'use strict';
// Runs the real script against throwaway repos: a bare one stands for GitHub, a clone for the installed template. HOME and the data
// folder are throwaway too, so the person's own extras and the template's own folder are never touched.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { parse } = require('./tillval.js');

const ROOT = path.join(__dirname, '..');
const DIRS = [];
process.on('exit', () => DIRS.forEach(dir => fs.rmSync(dir, { recursive: true, force: true })));

function git(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout;
}

// The extra's scripts: a mark in HOME while it is installed, with the version, so the tests see what really ran.
const INSTALL = version => `echo "${version} \${EXTRA:-}" > "$HOME/mark"\necho "Säg visa i en chatt."\n`;
const REMOVE = 'rm -f "$HOME/mark"\necho "Dina bilder finns kvar."\n';
const FAIL = 'echo "FEL: porten är upptagen"\nexit 3\n';

function sandbox({ branch = true } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tillval-test-'));
  DIRS.push(home);
  const origin = path.join(home, 'origin.git');
  const work = path.join(home, 'work');
  const extras = path.join(home, 'extras');
  const repo = path.join(home, 'template');
  git(home, 'init', '-q', '--bare', '-b', 'main', origin);
  git(home, 'clone', '-q', origin, work);
  for (const [name, text] of Object.entries({ 'version.txt': '2.13.0\n', 'CHANGELOG.md': '# Nytt\n\n## 2.13.0 – 2026-12-30\n\n- x\n', 'install.sh': 'exit 0\n' })) fs.writeFileSync(path.join(work, name), text);
  // The code itself is in the "installed" template, as `uppdatera` runs it from there.
  for (const name of ['tillval/tillval.js', 'hooks/update.js']) {
    fs.mkdirSync(path.join(work, path.dirname(name)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, name), path.join(work, name));
  }
  git(work, 'add', '.');
  git(work, 'commit', '-qm', 'main');
  git(work, 'push', '-q', 'origin', 'HEAD:main');
  git(home, 'clone', '-q', origin, repo);
  const s = { home, origin, repo, work, data: path.join(home, 'data'), items: [] };
  // Puts these extras on the branch: { id, version, namn, kraver, install, remove, news, without }.
  s.publish = (...items) => {
    if (!fs.existsSync(extras)) { fs.mkdirSync(extras); git(extras, 'init', '-q', '-b', 'tillval'); }
    for (const item of items) {
      const { id, version = '1.0.0', namn = 'PreV', kraver = null, install = INSTALL(version), remove = REMOVE, news = [version], without = false } = item;
      s.items = [...s.items.filter(x => x?.id !== id), { id, namn, version, kort: `Visar bilder (${id}).`, kraver }];
      if (without) continue;
      fs.mkdirSync(path.join(extras, id, 'app'), { recursive: true });
      fs.writeFileSync(path.join(extras, id, 'installera.sh'), install);
      fs.writeFileSync(path.join(extras, id, 'ta-bort.sh'), remove);
      fs.writeFileSync(path.join(extras, id, 'app', `v${version}.txt`), version);
      fs.writeFileSync(path.join(extras, id, 'NYTT.md'), `# Nytt\n\n${news.map(v => `## ${v} – 2026-12-30\n\n- Nytt i ${v}.\n`).join('\n')}`);
    }
    fs.writeFileSync(path.join(extras, 'tillval.json'), JSON.stringify({ tillval: s.items }));
    git(extras, 'add', '-A');
    git(extras, 'commit', '-qm', 'x', '--allow-empty');
    git(extras, 'push', '-qf', origin, 'HEAD:tillval');
  };
  s.offline = () => git(repo, 'remote', 'set-url', 'origin', path.join(home, 'gone.git'));
  s.env = more => ({ ...process.env, HOME: home, HERDR_TEMPLATE_REPO: repo, HERDR_TEMPLATE_DATA: s.data, HERDR_TILLVAL_WINDOWS: '1', ...more });
  s.run = (args, more) => spawnSync(process.execPath, [path.join(__dirname, 'tillval.js'), ...args], { encoding: 'utf8', env: s.env(more) });
  s.say = (prompt, script = 'tillval/tillval.js', args = ['hook'], more) => {
    const r = spawnSync(process.execPath, [path.join(repo, script), ...args], { input: JSON.stringify({ prompt }), encoding: 'utf8', env: s.env(more) });
    assert.strictEqual(r.status, 0, r.stderr);
    return r.stdout ? JSON.parse(r.stdout) : null;
  };
  s.update = () => s.say('uppdatera', 'hooks/update.js', []).stopReason;
  s.state = () => JSON.parse(fs.readFileSync(path.join(s.data, 'tillval.json'), 'utf8'));
  s.mark = () => { try { return fs.readFileSync(path.join(home, 'mark'), 'utf8').trim(); } catch { return null; } };
  s.files = () => fs.readdirSync(path.join(s.data, 'tillval')).sort();
  if (branch) s.publish({ id: 'prev' });
  return s;
}

test('only the command itself is the command; free wording goes to Claude', () => {
  assert.deepStrictEqual(parse(' Tillval. '), { action: 'list' });
  assert.deepStrictEqual(parse('tillval lista'), { action: 'list' });
  const known = name => /^prev$/i.test(name);
  assert.deepStrictEqual(parse('tillval PreV', known), { action: 'install', name: 'PreV' });
  for (const prompt of ['tillval PreV?', 'tillval varför', 'Tillval varför?', 'tillval ta bort prev?']) assert.strictEqual(parse(prompt, known), null, prompt);
  assert.deepStrictEqual(parse('tillval lägg till prev'), { action: 'install', name: 'prev' });
  for (const prompt of ['tillval ta bort prev', 'Tillval ta-bort prev', 'tillval tabort prev']) assert.deepStrictEqual(parse(prompt), { action: 'remove', name: 'prev' });
  assert.deepStrictEqual(parse('tillval uppdatera'), { action: 'update' });
  for (const prompt of ['jag vill ha PreV', 'finns det något nytt tillval?', 'tillval är en bra idé', 'tillvalet', 'tillval ../x', '']) assert.strictEqual(parse(prompt), null, prompt);
  assert.strictEqual(sandbox({ branch: false }).say('finns det tillval?'), null);
});

test('the list says what there is, what is new once, what one has, and what cannot be used here', () => {
  const s = sandbox();
  s.publish({ id: 'mac', namn: 'Macen', kraver: 'mac' });
  const first = s.say('tillval');
  assert.strictEqual(first.continue, false);
  assert.match(first.stopReason, /PreV {3}NYTT\n {4}Visar bilder \(prev\)\.\n {4}Lägg till det: tillval prev/);
  assert.match(first.stopReason, /Macen\n.*\n {4}Går inte på den här datorn: kräver mac/);
  assert.doesNotMatch(s.say('tillval').stopReason, /NYTT/);
  assert.match(s.run(['lista'], { HERDR_TILLVAL_WINDOWS: '0' }).stdout, /Lägg till det/, 'an extra without demands is for everyone');
  s.run(['installera', 'prev']);
  assert.match(s.say('tillval').stopReason, /Installerat \(1\.0\.0\)\. Ta bort det: tillval ta bort prev/);
  s.publish({ id: 'prev', version: '1.1.0' });
  assert.match(s.say('tillval').stopReason, /Version 1\.1\.0 finns: skriv uppdatera/);
});

test('install by name in any case, again over itself, and remove', () => {
  const s = sandbox();
  const out = s.say('tillval PREV', undefined, undefined, { EXTRA: 'env' }).stopReason;
  assert.match(out, /^PreV 1\.0\.0 är tillagt\.\n\nSäg visa i en chatt\.\n\nTa bort det igen: tillval ta bort prev$/);
  assert.strictEqual(s.mark(), '1.0.0 env', 'the environment comes along');
  assert.deepStrictEqual(s.state(), { installerade: { prev: '1.0.0' }, sedda: ['prev'] });
  assert.ok(fs.existsSync(path.join(s.data, 'tillval/prev/app/v1.0.0.txt')));
  assert.match(s.say('tillval prev').stopReason, /installerat på nytt/);
  assert.deepStrictEqual(s.files(), ['prev'], 'nothing left beside it');
  const gone = s.say('tillval ta bort prev').stopReason;
  assert.match(gone, /^PreV är borttaget\.\n\nDina bilder finns kvar\.$/);
  assert.strictEqual(s.mark(), null);
  assert.deepStrictEqual(s.files(), []);
  assert.deepStrictEqual(s.state(), { installerade: {}, sedda: ['prev'] });
  assert.match(s.say('tillval ta bort prev').stopReason, /inte installerat/);
});

test('an install that fails adds nothing, or puts the former version back', () => {
  const s = sandbox({ branch: false });
  s.publish({ id: 'prev', install: `touch "$HOME/half"\n${FAIL}`, remove: 'rm -f "$HOME/half"\n' });
  const r = s.run(['installera', 'prev']);
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /gick inte att installera, så det lades inte till:\nFEL: porten är upptagen/);
  assert.deepStrictEqual(s.files(), []);
  assert.ok(!fs.existsSync(path.join(s.home, 'half')), 'its own ta-bort.sh cleaned up');
  assert.deepStrictEqual(s.state(), { installerade: {}, sedda: [] });

  s.publish({ id: 'prev', version: '1.1.0' });
  s.run(['installera', 'prev']);
  s.publish({ id: 'prev', version: '1.2.0', install: `echo trasig > "$HOME/mark"\n${FAIL}` });
  const update = s.update();
  assert.match(update, /redan den senaste versionen \(2\.13\.0\)/);
  assert.match(update, /PreV 1\.2\.0 gick inte att installera:\nFEL: porten är upptagen\nVersion 1\.1\.0 är tillbaka/);
  assert.strictEqual(s.mark(), '1.1.0');
  assert.deepStrictEqual(s.state().installerade, { prev: '1.1.0' });
  assert.deepStrictEqual(s.files(), ['prev']);
  assert.ok(fs.existsSync(path.join(s.data, 'tillval/prev/app/v1.1.0.txt')));
});

test('a removal that fails removes nothing', () => {
  const s = sandbox({ branch: false });
  s.publish({ id: 'prev', remove: FAIL });
  s.run(['installera', 'prev']);
  const r = s.run(['ta-bort', 'PreV']);
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /gick inte att ta bort, så det ligger kvar:\nFEL: porten/);
  assert.deepStrictEqual(s.state().installerade, { prev: '1.0.0' });
  assert.deepStrictEqual(s.files(), ['prev']);
});

test('uppdatera takes newer versions of what is installed, with their news, and never adds another', () => {
  const s = sandbox();
  s.publish({ id: 'annat', namn: 'Annat' });
  assert.strictEqual(s.update(), 'Mallen är redan den senaste versionen (2.13.0).', 'nothing said about extras one does not have');
  s.run(['installera', 'prev']);
  assert.strictEqual(s.update(), 'Mallen är redan den senaste versionen (2.13.0).', 'nor when they are up to date');

  s.publish({ id: 'prev', version: '1.2.0', news: ['1.2.0', '1.1.0', '1.0.0'] }, { id: 'annat', namn: 'Annat', version: '9.0.0' });
  const out = s.update();
  assert.match(out, /redan den senaste versionen \(2\.13\.0\)\.\n\nTillvalet PreV är uppdaterat från version 1\.0\.0 till 1\.2\.0/);
  assert.match(out, /## 1\.2\.0[\s\S]*## 1\.1\.0/);
  assert.doesNotMatch(out, /## 1\.0\.0|Annat/);
  assert.deepStrictEqual(s.state().installerade, { prev: '1.2.0' });

  // Together with a new version of the template.
  fs.writeFileSync(path.join(s.work, 'version.txt'), '2.14.0\n');
  git(s.work, 'commit', '-qam', '2.14.0');
  git(s.work, 'push', '-q', 'origin', 'HEAD:main');
  s.publish({ id: 'prev', version: '1.3.0' });
  const both = s.update();
  assert.match(both, /från version 2\.13\.0 till 2\.14\.0/);
  assert.match(both, /PreV är uppdaterat från version 1\.2\.0 till 1\.3\.0/);
  assert.strictEqual(s.mark(), '1.3.0');
});

test('no branch on GitHub, and no GitHub: a clear answer, and the template updates as before', () => {
  const s = sandbox({ branch: false });
  assert.strictEqual(s.say('tillval').stopReason, 'Det finns inga tillval på GitHub än.');
  assert.match(s.say('tillval prev').stopReason, /inga tillval på GitHub än/);
  assert.strictEqual(s.update(), 'Mallen är redan den senaste versionen (2.13.0).');
  assert.strictEqual(s.run(['uppdatera']).stdout, 'Du har inga tillval. Skriv tillval för att se vilka som finns.\n');

  const t = sandbox();
  t.run(['installera', 'prev']);
  t.offline();
  const list = t.say('tillval').stopReason;
  assert.match(list, /kunde inte nå GitHub[\s\S]*Så här såg listan ut senast[\s\S]*Installerat \(1\.0\.0\)/);
  assert.match(t.say('tillval prev').stopReason, /kunde inte nå GitHub/);
  assert.strictEqual(t.mark(), '1.0.0');
  assert.match(t.say('tillval ta bort PreV').stopReason, /borttaget/, 'removing needs no network');
});

test('one that needs Windows is not installed without it, and says why', () => {
  const s = sandbox({ branch: false });
  s.publish({ id: 'prev', kraver: 'windows' });
  const none = { HERDR_TILLVAL_WINDOWS: '0' };
  assert.match(s.run(['lista'], none).stdout, /Går inte på den här datorn: kräver Windows/);
  const r = s.run(['installera', 'prev'], none);
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /PreV går inte att lägga till på den här datorn: PreV kräver Windows/);
  assert.strictEqual(s.run(['installera', 'prev']).status, 0);
});

test('a name or a list that tries to reach outside does nothing', () => {
  const s = sandbox();
  const keep = path.join(s.home, 'keep');
  fs.mkdirSync(keep);
  for (const name of ['../../keep', '..', '.', '/etc', 'prev/../../keep', '-rf', '']) {
    for (const word of ['installera', 'ta-bort']) assert.notStrictEqual(s.run([word, name]).status, 0, `${word} ${name}`);
  }
  s.items.push({ id: '../keep', namn: 'Ond', version: '1.0.0' }, { id: 'Stor', namn: 'Stor', version: '1.0.0' }, { id: 'ver', namn: 'Ver', version: '1; rm' }, null, 'x');
  s.publish({ id: 'tom', namn: 'Tom', without: true });
  const list = s.run(['lista']).stdout;
  assert.match(list, /PreV/);
  assert.doesNotMatch(list, /Ond|Stor|Ver\b/);
  assert.match(s.run(['installera', 'tom']).stdout, /inte dess mapp på GitHub/);
  // A state file someone has written in: the names in it are not trusted either.
  fs.writeFileSync(path.join(s.data, 'tillval.json'), JSON.stringify({ installerade: { '../../keep': '1.0.0' }, sedda: 'x' }));
  assert.match(s.run(['ta-bort', '../../keep']).stdout, /inte installerat/);
  assert.strictEqual(s.run(['uppdatera']).status, 0);
  assert.ok(fs.existsSync(keep));
});

test('a change that was cut off is put right by the next one, and two at once do not mix', () => {
  const s = sandbox();
  s.run(['installera', 'prev']);
  const dir = path.join(s.data, 'tillval');
  const setState = change => fs.writeFileSync(path.join(s.data, 'tillval.json'), JSON.stringify({ ...s.state(), ...change }));
  // Cut off after all was done but the clearing: the new version stays, and the old one goes.
  fs.cpSync(path.join(dir, 'prev'), path.join(dir, '.prev.old'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'prev', 'ny'), '');
  s.run(['lista']);
  assert.ok(fs.existsSync(path.join(dir, 'prev', 'ny')));
  assert.deepStrictEqual(s.files(), ['prev']);
  setState({ pagar: { id: 'prev', fore: '1.0.0' } });
  fs.renameSync(path.join(dir, 'prev'), path.join(dir, '.prev.old')); // cut off with the new half in place
  fs.mkdirSync(path.join(dir, 'prev'));
  fs.mkdirSync(path.join(dir, '.prev.new'));
  assert.match(s.run(['ta-bort', 'prev']).stdout, /borttaget/);
  assert.strictEqual(s.mark(), null);
  assert.deepStrictEqual(s.files(), []);
  fs.mkdirSync(path.join(dir, '.lock'));
  assert.match(s.run(['installera', 'prev']).stdout, /En annan chatt håller på/);
  const old = new Date(Date.now() - 3600e3);
  fs.utimesSync(path.join(dir, '.lock'), old, old);
  assert.strictEqual(s.run(['installera', 'prev']).status, 0);
});

test('a script that leaves a program running does not make the chat wait for it, and one that hangs is stopped', () => {
  const s = sandbox({ branch: false });
  s.publish({ id: 'prev', install: 'sleep 20 &\necho igång\n' }, { id: 'seg', namn: 'Seg', install: 'sleep 20\n' });
  let start = Date.now();
  assert.match(s.run(['installera', 'prev']).stdout, /igång/);
  assert.ok(Date.now() - start < 10000);
  start = Date.now();
  assert.match(s.run(['installera', 'seg', '--seconds=2']).stdout, /tog för lång tid/);
  assert.ok(Date.now() - start < 10000);
});

test('the status line tells of an extra not seen, until the list is opened, and of a newer version', () => {
  const s = sandbox();
  s.publish({ id: 'mac', namn: 'Macen', kraver: 'mac' });
  const line = path.join(ROOT, 'statusline', 'statusline.js');
  const env = s.env({ STATUSLINE_WINDOWS_USERS: path.join(s.home, 'none') });
  const check = () => assert.strictEqual(spawnSync(process.execPath, [line, 'check-update'], { env, encoding: 'utf8' }).status, 0);
  const show = () => spawnSync(process.execPath, [line], { env, input: '{}', encoding: 'utf8' }).stdout.replace(/\x1b\[[\d;]*m/g, '').split('\n')[0];
  check();
  assert.match(show(), /Nytt tillval: PreV, skriv tillval$/);
  s.say('tillval');
  assert.doesNotMatch(show(), /tillval/);
  s.publish({ id: 'a', namn: 'A' }, { id: 'b', namn: 'B' });
  check();
  assert.match(show(), /2 nya tillval: skriv tillval$/);
  s.say('tillval');
  s.run(['installera', 'prev']);
  s.publish({ id: 'prev', version: '1.1.0' });
  check();
  assert.match(show(), /⬆ Ny version av PreV: skriv uppdatera$/);
  s.update();
  assert.doesNotMatch(show(), /PreV/);
});

test('install.sh lays out the command and never adds an extra', () => {
  const install = fs.readFileSync(path.join(ROOT, 'install.sh'), 'utf8');
  assert.match(install, /extras="\$HOME\/\.local\/bin\/herdr-tillval"[\s\S]*mv "\$extras" "\$BACKUP_DIR\/"[\s\S]*ln -sfn "\$REPO\/tillval\/tillval\.js" "\$extras"/);
  assert.doesNotMatch(install, /tillval(\.js)?"? installera/);
  const link = path.join(sandbox({ branch: false }).home, 'herdr-tillval');
  fs.symlinkSync(path.join(__dirname, 'tillval.js'), link);
  assert.match(spawnSync(link, [], { encoding: 'utf8' }).stdout, /herdr-tillval lista/);
});

test('a folder that is not the template\'s own is left alone', () => {
  const s = sandbox();
  const own = path.join(s.data, 'tillval/prev');
  fs.mkdirSync(own, { recursive: true });
  fs.writeFileSync(path.join(own, 'installera.sh'), 'touch "$HOME/ran"');
  const r = s.run(['installera', 'prev']);
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout, /ligger redan en mapp/);
  assert.deepStrictEqual(fs.readdirSync(own), ['installera.sh']);
  assert.ok(!fs.existsSync(path.join(s.home, 'ran')));
});

test('a first install that was cut off goes away again, and one that cannot be cleared can be tried again or taken away', () => {
  const s = sandbox();
  s.run(['installera', 'prev']);
  fs.writeFileSync(path.join(s.data, 'tillval.json'), JSON.stringify({ installerade: {}, sedda: [], pagar: { id: 'prev', fore: null } }));
  s.run(['lista']);
  assert.strictEqual(s.mark(), null, 'its ta-bort.sh was run');
  assert.deepStrictEqual(s.files(), []);

  s.publish({ id: 'prev', version: '1.1.0', install: `touch "$HOME/half"\n${FAIL}`, remove: '[ -e "$HOME/ok" ] || exit 1\nrm -f "$HOME/half" "$HOME/mark"\n' });
  assert.match(s.run(['installera', 'prev']).stdout, /gick inte att installera:[\s\S]*En del av det ligger kvar/);
  assert.deepStrictEqual(s.files(), ['prev']);
  assert.match(s.run(['lista']).stdout, /Halvt installerat/);
  assert.strictEqual(s.run(['uppdatera', '--quiet']).stdout, '', 'uppdatera leaves it alone');
  fs.writeFileSync(path.join(s.home, 'ok'), '');
  assert.strictEqual(s.run(['ta-bort', 'prev']).status, 0);
  assert.ok(!fs.existsSync(path.join(s.home, 'half')));
  assert.deepStrictEqual(s.state().installerade, {});
});

test('an extra taken away by another chat meanwhile does not come back', () => {
  const s = sandbox();
  s.run(['installera', 'prev']);
  s.publish({ id: 'prev', version: '2.0.0' });
  // A git that lets the other chat in: it takes the extra away just after the list has been read.
  const bin = path.join(s.home, 'bin');
  fs.mkdirSync(bin);
  const real = spawnSync('bash', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(path.join(bin, 'git'), `#!/bin/bash
"${real}" "$@"; rc=$?
if [ "$3" = show ] && [ ! -e "$HOME/once" ]; then touch "$HOME/once"; "${process.execPath}" "${path.join(__dirname, 'tillval.js')}" ta-bort prev >"$HOME/other" 2>&1; fi
exit $rc
`, { mode: 0o755 });
  const r = s.run(['uppdatera'], { PATH: `${bin}:${process.env.PATH}` });
  assert.match(fs.readFileSync(path.join(s.home, 'other'), 'utf8'), /är borttaget/);
  assert.doesNotMatch(r.stdout, /undefined/);
  assert.deepStrictEqual(s.state().installerade, {});
  assert.strictEqual(s.mark(), null);
  // The list writes nothing while another chat is changing something.
  const before = fs.readFileSync(path.join(s.data, 'tillval.json'), 'utf8');
  s.publish({ id: 'annat', namn: 'Annat' });
  fs.mkdirSync(path.join(s.data, 'tillval/.lock'));
  assert.match(s.run(['lista']).stdout, /Annat/);
  assert.strictEqual(fs.readFileSync(path.join(s.data, 'tillval.json'), 'utf8'), before);
});

test('when the template took all the time, its own answer still comes, and the extras wait', () => {
  const s = sandbox();
  const slow = path.join(s.home, 'slow.js');
  fs.writeFileSync(slow, 'const now = Date.now; let n = 0; Date.now = () => now() + (n++ ? 286000 : 0);\n');
  const update = () => s.say('uppdatera', 'hooks/update.js', [], { NODE_OPTIONS: `--require ${slow}` }).stopReason;
  assert.strictEqual(update(), 'Mallen är redan den senaste versionen (2.13.0).');
  s.run(['installera', 'prev']);
  assert.match(update(), /^Mallen är redan den senaste versionen \(2\.13\.0\)\.\n\nDina tillval hann inte kollas/);
});
