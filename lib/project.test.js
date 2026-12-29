'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { projectOf } = require('./project.js');

test('a link to a folder is the folder itself, and one that is not there is as it was given', t => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'project-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'kod'));
  fs.symlinkSync(path.join(dir, 'kod'), path.join(dir, 'länk'));
  assert.strictEqual(projectOf(path.join(dir, 'länk')), path.join(dir, 'kod'));
  assert.strictEqual(projectOf(path.join(dir, 'saknas')), path.join(dir, 'saknas'));
});

test('the background programs are found by the template\'s own folder, whatever signs it has', t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'background-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const make = name => {
    const dir = path.join(base, name);
    for (const file of ['agentbox/box.js', 'theme/theme.js']) {
      fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      fs.writeFileSync(path.join(dir, file), 'setTimeout(() => {}, 60000);\n');
    }
    return dir;
  };
  const bash = (dir, line) => spawnSync('bash', ['-c', `set -euo pipefail; repo="$1"; . "$2"; ${line}`, 'test', dir, path.join(__dirname, 'background.sh')], { encoding: 'utf8' });
  const running = dir => spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' }).stdout.split('\n').filter(row => row.includes(`${dir}/`) && row.endsWith('run --session s1')).length;
  const stop = dir => bash(dir, 'pkill -f "$(repo_pattern)/" || true');
  const mine = make('Mall2.0 (1)');
  const other = make('Mall2x0 (1)');
  t.after(() => { stop(mine); stop(other); });
  assert.strictEqual(bash(mine, 'restart_background').status, 0, 'none running is no error');
  bash(other, 'start_background s1');
  bash(mine, 'start_background s1');
  bash(mine, 'start_background s1');
  bash(mine, 'restart_background; sleep 0.3');
  assert.strictEqual(running(mine), 2);
  assert.strictEqual(running(other), 2);
});
