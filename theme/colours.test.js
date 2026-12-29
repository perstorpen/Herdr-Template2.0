'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { COMMAND, choose, read, colourOf, hueOf, colourForNew } = require('./colours.js');
const { isHandledElsewhere } = require('../hooks/agent.js');

function sandbox(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'colours-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const herdr = path.join(dir, 'herdr');
  fs.writeFileSync(herdr, `#!/bin/sh\necho '{"result":{"workspaces":[{"workspace_id":"w1","label":"Webb"},{"workspace_id":"w2","label":"App"}]}}'\n`, { mode: 0o755 });
  const say = (prompt, space = 'w2') => {
    const env = { ...process.env, HERDR_TEMPLATE_DATA: dir, HERDR_BIN_PATH: herdr, HERDR_WORKSPACE_ID: space };
    if (!space) delete env.HERDR_WORKSPACE_ID;
    const run = spawnSync(process.execPath, [path.join(__dirname, 'colours.js')], { input: JSON.stringify({ prompt }), encoding: 'utf8', env });
    return run.stdout ? JSON.parse(run.stdout).stopReason : null;
  };
  return { file: path.join(dir, 'colours.json'), say };
}

test('färg <namn> gives the project the chat is in its colour, and no other', t => {
  const { file, say } = sandbox(t);
  assert.match(say('färg'), /App är blå\./);
  assert.match(say('Färg röd.'), /App är nu röd/);
  assert.deepStrictEqual(read(file), { App: 'röd' });
  assert.match(say('färg'), /App är röd/);
  assert.match(say('färg', 'w1'), /Webb är blå/);
  assert.match(say('färg blå'), /nu blå/);
  assert.strictEqual(hueOf('App', read(file)), null);
});

test('an unknown colour changes nothing, and outside herdr it says where it works', t => {
  const { file, say } = sandbox(t);
  assert.match(say('färg beige'), /finns inte\. Välj bland: blå, röd/);
  assert.match(say('färg röd', null), /i herdr/);
  assert.ok(!fs.existsSync(file));
});

test('other messages are left to the chat, and the command to this hook', () => {
  for (const prompt of ['färg på knappen ska vara röd', 'byt färg', 'färga knappen']) assert.ok(!COMMAND.test(prompt), prompt);
  assert.ok(isHandledElsewhere('färg röd') && isHandledElsewhere('färg'));
  assert.ok(!isHandledElsewhere('färg på knappen ska vara röd'));
});

test('a new project gets a colour no other has, and keeps the one it has', () => {
  assert.strictEqual(colourForNew('a', {}), 'röd');
  assert.strictEqual(colourForNew('b', { a: 'röd' }), 'grön');
  assert.strictEqual(colourForNew('b', { a: 'röd', b: 'gul' }), 'gul');
  const all = { a: 'röd', b: 'grön', c: 'lila', d: 'orange', e: 'turkos', f: 'rosa', g: 'gul' };
  assert.strictEqual(colourForNew('h', all), 'röd');
  assert.strictEqual(colourForNew('i', { ...all, h: 'röd' }), 'grön');
});

test('a file that cannot be read, or names no colour there is, leaves the space blue', t => {
  const { file } = sandbox(t);
  assert.strictEqual(hueOf('App', read(file)), null);
  assert.strictEqual(colourOf('App', { App: 'toString' }), 'blå');
  choose('App', 'röd', file);
  assert.strictEqual(hueOf('App', read(file)), 0);
  assert.strictEqual(hueOf(undefined, read(file)), null);
});
