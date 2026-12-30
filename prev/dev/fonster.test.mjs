// The window without a window: choice of screen from sample data, arguments and errors. Nothing here opens anything on the screen.
// What needs the real screen is tried by hand (docs/teknik.md, "The window").
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fonsterArgument, kontrolleraAdress, oppnaFonster, skapaGenvag } from '../app/fonster.mjs';

const WINDOWS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'windows');
const POWERSHELL = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const utanWindows = fs.existsSync(POWERSHELL) ? false : 'needs Windows PowerShell';
const wsokvag = (p) => execFileSync('wslpath', ['-w', p], { encoding: 'utf8' }).trim();

const LAPTOP = { namn: '\\\\.\\DISPLAY1', primar: true, id: '\\\\?\\DISPLAY#ABC1234#5&1a2b3c&0&UID256#{e6f07b5f}' };
const STOR = { namn: '\\\\.\\DISPLAY2', primar: false, id: '\\\\?\\DISPLAY#XYZ5678#5&1a2b3c&0&UID257#{e6f07b5f}' };
const kLaptop = (teknik = 2147483648) => ({ namn: 'DISPLAY\\ABC1234\\5&1a2b3c&0&UID256_0', teknik, aktiv: true });
const kStor = { namn: 'DISPLAY\\XYZ5678\\5&1a2b3c&0&UID257_0', teknik: 10, aktiv: true };

function valj(skarmar, kopplingar) {
  const fil = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'prev-')), 'data.json');
  fs.writeFileSync(fil, JSON.stringify({ skarmar, kopplingar }));
  try {
    return JSON.parse(execFileSync(POWERSHELL, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', wsokvag(path.join(WINDOWS, 'fonster.ps1')),
      '-Prov', 'valj', '-Data', wsokvag(fil)], { encoding: 'utf8' })).vald;
  } finally { fs.rmSync(path.dirname(fil), { recursive: true }); }
}

test('the laptop screen is chosen by how it is connected, not by which is the main screen', { skip: utanWindows }, () => {
  assert.deepEqual(valj([LAPTOP, STOR], [kLaptop(), kStor]), { namn: LAPTOP.namn, laptop: true });
  assert.deepEqual(valj([{ ...STOR, primar: true }, { ...LAPTOP, primar: false }], [kStor, kLaptop()]), { namn: LAPTOP.namn, laptop: true });
  assert.equal(valj([STOR, LAPTOP], [kStor, kLaptop(11)]).laptop, true, 'embedded DisplayPort');
  assert.equal(valj([STOR, LAPTOP], [kStor, kLaptop(13)]).laptop, true, 'embedded UDI');
});

test('without a laptop screen it is the main screen', { skip: utanWindows }, () => {
  const stor = { ...STOR, primar: true };
  assert.deepEqual(valj([stor], [kStor]), { namn: STOR.namn, laptop: false }, 'lid closed');
  assert.deepEqual(valj([stor], [kStor, { ...kLaptop(), aktiv: false }]), { namn: STOR.namn, laptop: false }, 'panel off');
  assert.deepEqual(valj([stor], [kStor, kLaptop()]), { namn: STOR.namn, laptop: false }, 'panel known but not in use');
  assert.deepEqual(valj([LAPTOP, STOR], []), { namn: LAPTOP.namn, laptop: false }, 'Windows does not tell the connections');
});

test('only the own address is opened, and it cannot break out of the command line', () => {
  assert.equal(kontrolleraAdress('http://127.0.0.1:4890/'), 'http://127.0.0.1:4890/');
  assert.equal(kontrolleraAdress('http://localhost:4890/?a=1#b'), 'http://localhost:4890/?a=1#b');
  for (const u of ['https://example.com/', 'http://127.0.0.1.example.com/', 'http://a@127.0.0.1/', 'file:///etc/passwd', 'javascript:1', '', undefined])
    assert.equal(kontrolleraAdress(u), null, String(u));
  assert.doesNotMatch(kontrolleraAdress('http://127.0.0.1:4890/?a=" --load-extension="x#"y'), /["\s]/);
});

test('arguments to the script', () => {
  assert.deepEqual(fonsterArgument('http://127.0.0.1:4890/'), ['-Url', 'http://127.0.0.1:4890/', '-Titel', 'PreV']);
  assert.deepEqual(fonsterArgument('u', { fonsterTitel: 'Prov', profil: 'C:\\p', edge: 'C:\\e.exe' }),
    ['-Url', 'u', '-Titel', 'Prov', '-Profil', 'C:\\p', '-Edge', 'C:\\e.exe']);
  assert.deepEqual(fonsterArgument('u', { vaxla: true }), ['-Url', 'u', '-Titel', 'PreV', '-Vaxla']);
  assert.deepEqual(fonsterArgument('u', { nyckelfil: 'N', version: 'v1' }), ['-Url', 'u', '-Titel', 'PreV', '-Nyckelfil', 'N', '-Version', 'v1']);
});

test('a foreign address, missing PowerShell and missing Edge give an error, not a crash', async () => {
  const fel = await oppnaFonster('https://example.com/');
  assert.equal(fel.ok, false); assert.match(fel.fel, /egen adress/);
  const utan = await oppnaFonster('http://127.0.0.1:4890/', { powershell: '/finns/inte.exe' });
  assert.equal(utan.ok, false); assert.equal(utan.nytt, false); assert.match(utan.fel, /PowerShell hittades inte/);
  assert.equal((await skapaGenvag({ powershell: '/finns/inte.exe' })).ok, false);
  if (utanWindows) return;
  const edge = await oppnaFonster('http://127.0.0.1:4890/', { edge: 'C:\\finns\\inte.exe' });
  assert.equal(edge.ok, false); assert.equal(edge.nytt, false); assert.match(edge.fel, /Edge hittades inte/);
});

test('a script that answers nonsense gives an error', async () => {
  const r = await oppnaFonster('http://127.0.0.1:4890/', { powershell: '/bin/false' });
  assert.equal(r.ok, false); assert.match(r.fel, /Windows kunde inte nås/);
});

test('the scripts start with a BOM (Swedish letters in PowerShell 5.1) and the icon is an icon', () => {
  for (const f of ['fonster.ps1', 'genvag.ps1', 'ta-bort.ps1']) assert.equal(fs.readFileSync(path.join(WINDOWS, f)).subarray(0, 3).toString('hex'), 'efbbbf', f);
  const ico = fs.readFileSync(path.join(WINDOWS, 'prev.ico'));
  assert.equal(ico.readUInt16LE(2), 1);
  for (let n = 0; n < ico.readUInt16LE(4); n++)
    assert.equal(ico.subarray(ico.readUInt32LE(6 + 16 * n + 12)).subarray(1, 4).toString(), 'PNG');
});
