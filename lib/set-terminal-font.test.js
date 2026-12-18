'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const face = 'CaskaydiaMono NF';
const background = '#0b1424';
const ubuntu = { name: 'Ubuntu', font: { face }, background };

function run(t, settings) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'terminal-settings-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'settings.json');
  fs.writeFileSync(file, typeof settings === 'string' ? settings : JSON.stringify(settings));
  const output = path.join(dir, 'output.json');
  const fd = fs.openSync(output, 'w');
  try {
    execFileSync(process.execPath, [path.join(__dirname, 'set-terminal-font.js'), file, face],
      { stdio: ['ignore', fd, 'inherit'] });
  } finally {
    fs.closeSync(fd);
  }
  return fs.readFileSync(output, 'utf8');
}

test('all Ubuntu profiles get the font and navy background', t => {
  const list = [{ name: 'Ubuntu' }, { name: 'Ubuntu-24.04', font: { size: 14 } }];
  assert.deepEqual(JSON.parse(run(t, { profiles: { list } })).profiles.list, [
    ubuntu, { name: 'Ubuntu-24.04', font: { size: 14, face }, background }
  ]);
});

test('correct settings print nothing', t => {
  assert.equal(run(t, { profiles: { list: [ubuntu] } }), '');
});

test('a correct font still allows a background change', t => {
  const list = [{ ...ubuntu, background: '#000000' }];
  assert.deepEqual(JSON.parse(run(t, { profiles: { list } })).profiles.list, [ubuntu]);
});

test('a correct background still allows a font change', t => {
  const list = [{ ...ubuntu, font: { face: 'Consolas' } }];
  assert.deepEqual(JSON.parse(run(t, { profiles: { list } })).profiles.list, [ubuntu]);
});

test('comments and trailing commas are accepted', t => {
  const output = run(t, `{
    // Windows Terminal profiles
    "profiles": { "list": [{ "name": "Ubuntu", }, /* last */ ] },
  }`);
  assert.deepEqual(JSON.parse(output).profiles.list, [ubuntu]);
});

test('without Ubuntu the defaults get both settings', t => {
  const list = [{ name: 'PowerShell' }];
  const output = run(t, { profiles: { list } });
  assert.deepEqual(JSON.parse(output).profiles, { list, defaults: { font: { face }, background } });
});

test('with Ubuntu present, PowerShell and defaults stay untouched', t => {
  const shell = { name: 'PowerShell', font: { face: 'Consolas' }, background: '#ffffff' };
  const defaults = { background: '#333333' };
  const output = run(t, { profiles: { defaults, list: [shell, { name: 'Ubuntu' }] } });
  assert.deepEqual(JSON.parse(output).profiles, { defaults, list: [shell, ubuntu] });
});
