'use strict';
// Runs the real hook against a throwaway projects folder, with a stand-in for start.sh that only notes what it was asked.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { parse, folderName } = require('./project.js');

const SCRIPT = path.join(__dirname, 'project.js');
const DIRS = [];
process.on('exit', () => DIRS.forEach(dir => fs.rmSync(dir, { recursive: true, force: true })));

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-test-'));
  DIRS.push(dir);
  const start = path.join(dir, 'start.sh');
  fs.writeFileSync(start, `echo "$@" >> '${dir}/started'\n`);
  return { dir, root: path.join(dir, 'projekt'), start, started: path.join(dir, 'started') };
}

function say(box, prompt, inHerdr = true) {
  const env = { ...process.env, HERDR_TEMPLATE_PROJECTS: box.root, HERDR_TEMPLATE_START: box.start, HERDR_TEMPLATE_DATA: box.dir };
  if (inHerdr) env.HERDR_SOCKET_PATH = '/tmp/x.sock'; else delete env.HERDR_SOCKET_PATH;
  const r = spawnSync(process.execPath, [SCRIPT], { input: JSON.stringify({ prompt }), encoding: 'utf8', env });
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout) : null;
}

const startedWith = async box => {
  for (let i = 0; i < 40 && !fs.existsSync(box.started); i += 1) await new Promise(r => setTimeout(r, 50));
  return fs.existsSync(box.started) ? fs.readFileSync(box.started, 'utf8').trim() : '';
};

test('nytt projekt makes the folder and opens it in a space of its own', async () => {
  const box = sandbox();
  const out = say(box, 'nytt projekt Kundportal Väst');
  assert.strictEqual(out.continue, false);
  assert.match(out.stopReason, /Projektet Kundportal-Väst är startat .* egen space.* Dess färg är röd/);
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(box.dir, 'colours.json'), 'utf8')), { 'Kundportal-Väst': 'röd' });
  assert.ok(fs.statSync(path.join(box.root, 'Kundportal-Väst')).isDirectory());
  assert.strictEqual(await startedWith(box), `--space ${path.join(box.root, 'Kundportal-Väst')}`);
});

test('öppna projekt opens one that is there, and says so when it is not', async () => {
  const box = sandbox();
  assert.match(say(box, 'öppna projekt saknas').stopReason, /inget projekt som heter saknas/);
  assert.ok(!fs.existsSync(box.started));
  fs.mkdirSync(path.join(box.root, 'kod'), { recursive: true });
  assert.match(say(box, 'Öppna projekt kod').stopReason, /Projektet kod öppnas i sin space/);
  assert.ok(!fs.existsSync(path.join(box.dir, 'colours.json')), 'a project from before stays blue');
  assert.strictEqual(await startedWith(box), `--space ${path.join(box.root, 'kod')}`);
});

test('projekt lists the projects', () => {
  const box = sandbox();
  assert.match(say(box, 'projekt').stopReason, /inga projekt .* nytt projekt <namn>/);
  fs.mkdirSync(path.join(box.root, 'b'), { recursive: true });
  fs.mkdirSync(path.join(box.root, 'a'), { recursive: true });
  assert.match(say(box, 'projekt').stopReason, /:\n {2}a\n {2}b\n/);
});

test('a name that could reach outside the projects folder is refused, and nothing is made', () => {
  const box = sandbox();
  for (const name of ['../ut', '.dold', 'a/b', '', 'x'.repeat(61)]) {
    assert.match(say(box, `nytt projekt ${name}`).stopReason, /Skriv ett namn efter projekt/);
  }
  assert.ok(!fs.existsSync(box.root));
});

test('outside herdr the user is told where it works', () => {
  const box = sandbox();
  assert.match(say(box, 'nytt projekt x', false).stopReason, /öppnas i herdr/);
  assert.ok(!fs.existsSync(box.started));
});

test('other messages are left to the chat', () => {
  assert.strictEqual(parse('vilket projekt ska vi börja med?'), null);
  assert.strictEqual(parse('nytt projektledarverktyg'), null);
  assert.deepStrictEqual(parse('Nytt projekt  hemsida.'), { open: false, name: 'hemsida' });
  assert.strictEqual(folderName('  två ord '), 'två-ord');
});
