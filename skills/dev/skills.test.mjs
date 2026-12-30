// Runs the real scripts in throwaway homes. node --test skills/dev/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = path.join(import.meta.dirname, '..');
const LIST = JSON.parse(fs.readFileSync(path.join(ROOT, 'lista.json'), 'utf8'));

function home(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skills-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const here = path.join(dir, 'extra');
  fs.cpSync(ROOT, here, { recursive: true });
  const env = { ...process.env, HOME: dir };
  const run = (cmd, ...args) => { const r = spawnSync(cmd, args, { env, cwd: here, encoding: 'utf8' }); return { rc: r.status, ut: r.stdout + r.stderr }; };
  const skills = path.join(dir, '.claude/skills');
  return { dir, here, env, skills, sh: (name) => run('bash', name), cmd: (...a) => run(path.join(dir, '.local/bin/herdr-skills'), ...a), names: () => (fs.existsSync(skills) ? fs.readdirSync(skills).sort() : []) };
}

test('the list, the package folders and SKILLS.md say the same', () => {
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'paket')).sort(), Object.keys(LIST.hamta).sort());
  const text = fs.readFileSync(path.join(ROOT, 'SKILLS.md'), 'utf8');
  for (const [name, kort] of [...Object.entries(LIST.hamta), ...Object.entries(LIST.mallen)]) assert.ok(text.includes(`[\`${name}\`]`) && text.includes(kort), name);
  for (const name of Object.keys(LIST.hamta)) {
    assert.match(fs.readFileSync(path.join(ROOT, 'paket', name, 'SKILL.md'), 'utf8'), new RegExp(`^---\\nname: "?${name}"?\\n`));
    const own = ['full-system-review', 'build-a-system', 'virustotal-check'].includes(name);
    assert.equal(['LICENSE', 'LICENSE.txt'].some((f) => fs.existsSync(path.join(ROOT, 'paket', name, f))), !own, `${name}: licence`);
  }
});

test('installing fetches nothing; one is fetched and removed by name; all goes with the list', (t) => {
  const h = home(t);
  const first = h.sh('installera.sh');
  assert.equal(first.rc, 0, first.ut);
  assert.match(first.ut, /SKILLS ATT VÄLJA[\s\S]*pdf/);
  assert.deepEqual(h.names(), ['valj-skills']);
  assert.equal(h.cmd('hamta', 'PDF', 'xlsx').rc, 0);
  assert.deepEqual(h.names(), ['pdf', 'valj-skills', 'xlsx']);
  assert.match(h.cmd('lista').ut, /✔ pdf[\s\S]* {4}docx/);
  assert.match(h.cmd('ta-bort', 'xlsx').ut, /borttagen/);
  assert.deepEqual(h.names(), ['pdf', 'valj-skills']);
  assert.match(h.cmd('hamta', 'grill-me').ut, /följer redan med mallen/);
  for (const bad of ['finnsinte', '../x', 'constructor', '__proto__']) assert.equal(h.cmd('hamta', bad).rc, 1, bad);
  assert.equal(h.sh('installera.sh').rc, 0, 'again over itself');
  assert.equal(h.sh('ta-bort.sh').rc, 0);
  assert.deepEqual(h.names(), []);
  assert.deepEqual(fs.readdirSync(path.join(h.dir, '.local/bin')), []);
});

test('the person\'s own skill is never replaced or removed, and their changes are kept', (t) => {
  const h = home(t);
  h.sh('installera.sh');
  fs.mkdirSync(path.join(h.skills, 'pdf'));
  fs.writeFileSync(path.join(h.skills, 'pdf/SKILL.md'), 'min');
  const r = h.cmd('hamta', 'pdf');
  assert.equal(r.rc, 1);
  assert.match(r.ut, /egen skill/);
  assert.equal(h.cmd('ta-bort', 'pdf').rc, 1);
  h.cmd('hamta', 'docx');
  fs.appendFileSync(path.join(h.skills, 'docx/SKILL.md'), 'mitt tillägg');
  h.sh('ta-bort.sh');
  assert.deepEqual(h.names(), ['pdf']);
  assert.equal(fs.readFileSync(path.join(h.skills, 'pdf/SKILL.md'), 'utf8'), 'min');
  const [kept] = fs.readdirSync(path.join(h.dir, '.herdr-template-backups'));
  assert.match(fs.readFileSync(path.join(h.dir, '.herdr-template-backups', kept, 'SKILL.md'), 'utf8'), /mitt tillägg/);
});

test('a new version of the list updates the chosen ones only', (t) => {
  const h = home(t);
  h.sh('installera.sh');
  h.cmd('hamta', 'pdf', 'xlsx');
  fs.rmSync(path.join(h.skills, 'xlsx'), { recursive: true }); // taken away by hand
  fs.mkdirSync(path.join(h.skills, 'pdf/scripts/__pycache__'));
  for (const name of ['pdf', 'xlsx', 'docx']) fs.appendFileSync(path.join(h.here, 'paket', name, 'SKILL.md'), '\nny');
  assert.match(h.sh('installera.sh').ut, /pdf är uppdaterad/);
  assert.deepEqual(h.names(), ['pdf', 'valj-skills']);
  assert.match(fs.readFileSync(path.join(h.skills, 'pdf/SKILL.md'), 'utf8'), /ny$/);
  assert.ok(!fs.existsSync(path.join(h.dir, '.herdr-template-backups')));
});

test('another program or skill by the same name stops the install', (t) => {
  const h = home(t);
  fs.mkdirSync(path.join(h.dir, '.local/bin'), { recursive: true });
  fs.writeFileSync(path.join(h.dir, '.local/bin/herdr-skills'), 'x');
  assert.equal(h.sh('installera.sh').rc, 1);
  h.sh('ta-bort.sh');
  assert.equal(fs.readFileSync(path.join(h.dir, '.local/bin/herdr-skills'), 'utf8'), 'x');
});

test('own files in the chooser, links, a swapped folder and an own __pycache__ file survive', (t) => {
  const h = home(t);
  const backups = () => { try { return fs.readdirSync(path.join(h.dir, '.herdr-template-backups')); } catch { return []; } };
  h.sh('installera.sh');
  fs.appendFileSync(path.join(h.skills, 'valj-skills/SKILL.md'), 'min rad');
  assert.match(h.sh('installera.sh').ut, /Du hade ändrat i valj-skills/);
  assert.equal(backups().length, 1);
  h.sh('ta-bort.sh');
  const own = path.join(h.dir, 'egen');
  fs.mkdirSync(own);
  fs.writeFileSync(path.join(own, 'SKILL.md'), 'herdr-skills lista');
  fs.symlinkSync('../../egen', path.join(h.skills, 'valj-skills'));
  assert.equal(h.sh('installera.sh').rc, 1);
  h.sh('ta-bort.sh');
  assert.equal(fs.readFileSync(path.join(own, 'SKILL.md'), 'utf8'), 'herdr-skills lista');
  fs.unlinkSync(path.join(h.skills, 'valj-skills'));

  h.sh('installera.sh');
  h.cmd('hamta', 'pdf', 'xlsx', 'docx');
  fs.mkdirSync(path.join(h.skills, 'pdf/min__pycache__'));
  fs.writeFileSync(path.join(h.skills, 'pdf/min__pycache__/egen.pyc'), 'min fil');
  h.cmd('ta-bort', 'pdf');
  assert.equal(backups().length, 2);
  fs.rmSync(path.join(h.skills, 'xlsx'), { recursive: true });
  fs.symlinkSync('../../egen', path.join(h.skills, 'xlsx')); // their own in its place
  fs.rmSync(path.join(h.skills, 'docx'), { recursive: true });
  fs.cpSync(own, path.join(h.skills, 'docx'), { recursive: true });
  for (const name of ['xlsx', 'docx']) fs.appendFileSync(path.join(h.here, 'paket', name, 'SKILL.md'), '\nny');
  h.sh('installera.sh');
  h.sh('ta-bort.sh');
  assert.deepEqual(h.names(), ['docx', 'xlsx']);
});

test('two at once both count, and a run that was cut off is put right', async (t) => {
  const h = home(t);
  h.sh('installera.sh');
  const go = (...a) => new Promise((done) => { spawn(path.join(h.dir, '.local/bin/herdr-skills'), a, { env: h.env }).on('exit', done); });
  await Promise.all(['pdf', 'docx', 'xlsx', 'pptx'].map((name) => go('hamta', name)));
  assert.equal((h.cmd('lista').ut.match(/✔ (pdf|docx|xlsx|pptx) /g) ?? []).length, 4);
  const dead = spawnSync('true').pid;
  fs.renameSync(path.join(h.skills, 'pdf'), path.join(h.skills, `.herdr-skills-byt-${dead}-pdf-aaaaaa`));
  fs.mkdirSync(path.join(h.skills, `.herdr-skills-ny-${dead}-docx-aaaaaa`));
  fs.mkdirSync(path.join(h.skills, '.herdr-skills-ny-9999999-min')); // looks like ours, is not
  fs.mkdirSync(path.join(h.skills, `.herdr-skills-ny-${dead}-min-bbbbbb`));
  fs.writeFileSync(path.join(h.skills, `.herdr-skills-ny-${dead}-min-bbbbbb`, 'x'), 'min');
  h.sh('installera.sh');
  assert.ok(h.names().includes('pdf'), 'an update that was cut off does not lose the skill');
  assert.equal(fs.readdirSync(path.join(h.dir, '.herdr-template-backups')).length, 1);
  await Promise.all([go('hamta', 'pdf'), go('hamta', 'pdf')]);
  h.sh('ta-bort.sh');
  assert.deepEqual(h.names(), ['.herdr-skills-ny-9999999-min']);
});
