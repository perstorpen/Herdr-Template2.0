// Laying out and taking away, in a throwaway home without the desktop.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HAR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
function hem() {
  const H = fs.mkdtempSync(path.join(os.tmpdir(), 'prev-hem-')), app = path.join(H, 't', 'prev');
  fs.mkdirSync(path.join(H, '.local/bin'), { recursive: true }); fs.mkdirSync(path.join(H, '.codex'));
  fs.cpSync(HAR, app, { recursive: true });
  fs.symlinkSync(process.execPath, path.join(H, '.local/bin/node'));
  const env = { ...process.env, HOME: H, PREV_UTAN_GENVAG: '1', PREV_PORT: '4940', PREV_DATA: path.join(H, 'data') };
  const kor = (...a) => { const r = spawnSync(a[0], a.slice(1), { env, encoding: 'utf8' }); return { rc: r.status, ut: r.stdout + r.stderr }; };
  return { H, app, kor, finns: (f) => fs.existsSync(path.join(H, f)), skriv: (f, t) => { fs.mkdirSync(path.dirname(path.join(H, f)), { recursive: true }); fs.writeFileSync(path.join(H, f), t); }, las: (f) => fs.readFileSync(path.join(H, f), 'utf8') };
}
const SKILLS = ['.claude/skills/prev/SKILL.md', '.codex/skills/prev/SKILL.md'];

test('in, used, in again with the server running, and out; what was shown stays', () => {
  const h = hem();
  try {
    assert.equal(h.kor('bash', `${h.app}/installera.sh`).rc, 0);
    for (const s of SKILLS) assert.ok(h.finns(s), s);
    assert.match(h.kor(`${h.H}/.local/bin/prev`, path.join(HAR, 'README.md'), '--tyst').ut, /Ligger i PreV/);
    for (let i = 0; i < 3; i++) { const r = h.kor('bash', `${h.app}/installera.sh`); assert.equal(r.rc, 0, r.ut); assert.doesNotMatch(r.ut, /Port/); }
    assert.match(h.kor(`${h.H}/.local/bin/prev`, '--lista').ut, /README\.md/);
    const r = h.kor('bash', `${h.app}/ta-bort.sh`);
    assert.equal(r.rc, 0, r.ut);
    for (const f of [...SKILLS, '.local/bin/prev']) assert.equal(h.finns(f), false, f);
    assert.ok(h.finns('data/poster'));
  } finally { h.kor(`${h.app}/prev`, '--stoppa'); fs.rmSync(h.H, { recursive: true, force: true }); }
});

test('another program or skill with the same name is left alone, also when taken away', () => {
  for (const f of ['.local/bin/prev', SKILLS[0]]) {
    const h = hem();
    try {
      h.skriv(f, 'mitt eget');
      const r = h.kor('bash', `${h.app}/installera.sh`);
      assert.equal(r.rc, 1); assert.match(r.ut, /Det finns redan/);
      assert.equal(h.kor('bash', `${h.app}/ta-bort.sh`).rc, 0);
      assert.equal(h.las(f), 'mitt eget');
    } finally { fs.rmSync(h.H, { recursive: true, force: true }); }
  }
});
