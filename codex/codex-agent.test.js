'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');
const { leadArgs, uiText, NAME } = require('./codex-agent');

const plain = text => text.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, '');

test('the Codex window starts in its folder with automatic review, and resumes there once it has run', () => {
  const first = leadArgs('/p', false);
  assert.deepStrictEqual(first.slice(0, 3), ['-C', '/p', '--approve-for-me']);
  assert.ok(!first.includes('resume'));
  assert.deepStrictEqual(leadArgs('/p', true).slice(0, 2), ['resume', '--last']);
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

test('without a command it prints its commands, and outside herdr it says so', () => {
  const tool = path.join(__dirname, 'codex-agent');
  const help = spawnSync(process.execPath, [tool], { encoding: 'utf8' });
  assert.strictEqual(help.status, 0);
  assert.match(help.stdout, /codex-agent ui/);
  const outside = spawnSync(process.execPath, [tool, 'lead'], { encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.strictEqual(outside.status, 1);
  assert.match(outside.stderr, /herdr/);
});
