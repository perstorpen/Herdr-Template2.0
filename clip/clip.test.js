'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const COPY = ['-NoProfile', '-NonInteractive', '-Command', '[Console]::InputEncoding = [Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())'];

// Two stand-ins that write what they got to files, so the test never touches the real clipboard.
function run(t, args, input, clipBody) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clip = path.join(dir, 'clip');
  const real = path.join(dir, 'real');
  fs.writeFileSync(clip, `#!/bin/sh\necho x >> ${dir}/tries\n${clipBody || `cat > ${dir}/copied`}\n`, { mode: 0o700 });
  fs.writeFileSync(real, `#!/bin/sh\nprintf '%s\\n' "$@" > ${dir}/args\ncat > ${dir}/stdin\nexit 7\n`, { mode: 0o700 });
  const done = spawnSync(path.join(__dirname, 'powershell.exe'), args, { input, env: { ...process.env, CLIP_EXE: clip, POWERSHELL_EXE: real } });
  const read = name => { try { return fs.readFileSync(path.join(dir, name)); } catch { return null; } };
  return { status: done.status, copied: read('copied'), args: read('args'), stdin: read('stdin'), tries: read('tries') };
}

test('a copy goes to clip.exe with every letter right and no mark first', t => {
  const text = 'Hej på dig → åäö 😀\nrad två';
  const got = run(t, COPY, text);
  assert.strictEqual(got.status, 0);
  assert.strictEqual(got.copied.toString('utf16le'), text);
  assert.strictEqual(got.args, null);
});

test('a single å goes in the old letter table', t => {
  assert.deepStrictEqual([...run(t, COPY, 'å').copied], [0x86]);
});

test('a clipboard that stays busy is tried again, then left to PowerShell with the same text', t => {
  const got = run(t, COPY, 'text', 'exit 1');
  assert.strictEqual(got.tries.toString().trim().split('\n').length, 4);
  assert.strictEqual(got.stdin.toString(), 'text');
  assert.strictEqual(got.status, 7);
});

test('every other call reaches the real PowerShell as it came', t => {
  const args = ['-NoProfile', '-Command', 'Write-Output "a b"; Set-Clipboard -Value x'];
  const got = run(t, args, 'in');
  assert.strictEqual(got.args.toString(), `${args.join('\n')}\n`);
  assert.strictEqual(got.stdin.toString(), 'in');
  assert.strictEqual(got.status, 7);
  assert.strictEqual(got.copied, null);
});

test('a command that only holds the copy among other things is PowerShell\'s', t => {
  const copy = 'Set-Clipboard -Value ([Console]::In.ReadToEnd())';
  for (const command of [`Write-Output '${copy}'`, `Get-Date; ${copy}`, `${copy}; Get-Date`]) {
    const got = run(t, ['-NoProfile', '-Command', command], 'in');
    assert.strictEqual(got.copied, null, command);
    assert.strictEqual(got.status, 7, command);
  }
  assert.strictEqual(run(t, ['-Command', copy], 'bara kopian').copied.toString('utf16le'), 'bara kopian');
});
