// The server and the store, on a port and a data folder of their own.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import net from 'node:net';
import fsp from 'node:fs/promises';
import { Lager, GRANS } from '../app/lager.mjs';

const PORT = 4970, S = `http://127.0.0.1:${PORT}`, I = `http://127.0.0.1:${PORT + 1}`;
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'prev-prov-'));
const DATA = path.join(T, 'data'), K = path.join(T, 'kalla');
const skriv = (n, d) => { const f = path.join(K, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d); return f; };
const sov = (ms) => new Promise((k) => setTimeout(k, ms));
let server, nyckel;
async function start() {
  server = spawn(process.execPath, [new URL('../app/server.mjs', import.meta.url).pathname], { env: { ...process.env, PREV_PORT: PORT, PREV_DATA: DATA }, stdio: 'inherit' });
  for (let i = 0; i < 50; i++) { try { await fetch(`${S}/api/status`); break; } catch { await sov(100); } }
  nyckel = fs.readFileSync(path.join(DATA, 'nyckel'), 'utf8');
}
const stopp = () => new Promise((k) => { server.on('exit', k); server.kill(); });
const post = (vag, data, h = {}) => fetch(S + vag, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PreV': '1', 'X-Nyckel': nyckel, ...h }, body: JSON.stringify(data) });
const visa = async (d) => { const r = await post('/api/visa', d); return { kod: r.status, ...(await r.json()) }; };
const lista = async () => (await (await fetch(`${S}/api/lista`)).json()).poster;
const ra = (port, vag, headers = {}, method = 'GET') => new Promise((ok, nej) => http.request({ host: '127.0.0.1', port, path: vag, method, headers }, (r) => { let b = ''; r.on('data', (d) => { b += d; }); r.on('end', () => ok({ kod: r.statusCode, b, h: r.headers })); }).on('error', nej).end());

before(start);
after(async () => { await stopp(); fs.rmSync(T, { recursive: true, force: true }); });

test('a picture is shown, the same again is no new version, a changed one is', async () => {
  const f = skriv('a.png', 'ett');
  const a = await visa({ kalla: f, space: 'Hemma', flik: 'Q' });
  assert.equal(a.post.typ, 'bild'); assert.equal(a.ny, true); assert.equal(a.post.titel, 'a.png');
  const b = await visa({ kalla: f, titel: 'Bilden' });
  assert.equal(b.nyVersion, false); assert.equal(b.post.id, a.post.id); assert.equal(b.post.versioner.length, 1);
  fs.writeFileSync(f, 'tva!');
  const c = await visa({ kalla: f });
  assert.equal(c.post.versioner.length, 2); assert.equal(c.post.titel, 'Bilden');
  assert.equal(await (await fetch(c.post.versioner[0].url)).text(), 'ett');
  const r = await fetch(c.post.versioner[1].url);
  assert.equal(await r.text(), 'tva!'); assert.equal(r.headers.get('content-type'), 'image/png'); assert.equal(r.headers.get('access-control-allow-origin'), S);
});

test('a page takes with it what it points to, and nothing outside its folder', async () => {
  skriv('hemlig.txt', 'hemligt');
  skriv('sajt/.env', 'NYCKEL=1');
  skriv('sajt/orord.txt', 'x');
  skriv('sajt/css/s.css', '@import "t.css"; b{background:url(../bild å.png)}');
  skriv('sajt/css/t.css', 'i{}'); skriv('sajt/bild å.png', 'p'); skriv('sajt/m.js', 'import "./n.js"'); skriv('sajt/n.js', '1');
  const f = skriv('sajt/sida.html', '<link href="css/s.css"><script type=module src="/m.js"></script><img src="../hemlig.txt"><img src=".env"><img src="https://x.se/a.png">');
  const { post: p } = await visa({ kalla: f });
  const bas = p.versioner[0].url.replace(/sida\.html$/, '');
  for (const n of ['css/s.css', 'css/t.css', 'bild%20%C3%A5.png', 'm.js', 'n.js']) assert.equal((await fetch(bas + n)).status, 200, n);
  for (const n of ['orord.txt', '.env', '..%2fhemlig.txt', '%2e%2e/%2e%2e/post.json', '..%2f..%2f..%2fnyckel']) assert.equal((await fetch(bas + n)).status, 404, n);
  const r = await fetch(`${I}/m.js`, { headers: { Referer: p.versioner[0].url } });
  assert.equal(r.status, 200); assert.equal(r.url, `${bas}m.js`);
});

test('a folder: index.html is needed, hidden files, node_modules and links out are left out', async () => {
  skriv('app/index.html', 'hej'); skriv('app/.env', 'x'); skriv('app/node_modules/a.js', 'x'); skriv('app/under/index.html', 'under');
  fs.symlinkSync(path.join(K, 'hemlig.txt'), path.join(K, 'app/lank.txt'));
  fs.symlinkSync('.', path.join(K, 'app/runt'));
  const { post: p } = await visa({ kalla: path.join(K, 'app') });
  const bas = p.versioner[0].url.replace(/index\.html$/, '');
  assert.equal(await (await fetch(bas)).text(), 'hej');
  assert.equal(await (await fetch(`${bas}under/`)).text(), 'under');
  for (const n of ['.env', 'node_modules/a.js', 'lank.txt']) assert.equal((await fetch(bas + n)).status, 404, n);
  skriv('tom/a.txt', '');
  assert.match((await visa({ kalla: path.join(K, 'tom') })).fel, /index\.html/);
});

test('a change in the source comes by itself, with an event', async () => {
  const f = skriv('levande.html', 'v1');
  const { post: p } = await visa({ kalla: f });
  assert.equal(p.levande, true);
  const r = await fetch(`${S}/api/handelser`); const las = r.body.getReader(); const d = new TextDecoder(); let s = '';
  fs.writeFileSync(f, 'version2');
  const slut = Date.now() + 8000;
  while (!/"skal":"version"/.test(s) && Date.now() < slut) s += d.decode((await las.read()).value);
  await las.cancel();
  assert.match(s, new RegExp(`event: andrat\\ndata: {"id":"${p.id}","skal":"version"}`));
  const q = (await lista()).find((x) => x.id === p.id);
  assert.equal(q.versioner.length, 2); assert.equal(await (await fetch(q.versioner[1].url)).text(), 'version2');
  fs.rmSync(f); await sov(2500);
  assert.equal((await lista()).find((x) => x.id === p.id).versioner.length, 2, 'the last version stays when the source is gone');
});

test('addresses, fixed names, text, and what cannot be shown', async () => {
  const a = await visa({ adress: 'http://localhost:3000' });
  assert.equal(a.post.typ, 'adress'); assert.equal(a.post.versioner[0].url, 'http://localhost:3000/'); assert.equal(a.post.titel, 'localhost:3000');
  assert.match((await visa({ adress: 'file:///etc/passwd' })).fel, /http/);
  const x = await visa({ kalla: skriv('x1.png', '1'), namn: 'skiss' }), y = await visa({ kalla: skriv('x2.jpg', '2'), namn: 'skiss' });
  assert.equal(x.post.id, y.post.id); assert.equal(y.post.versioner.length, 2);
  assert.equal((await visa({ kalla: skriv('t.konstig', 'text å') })).post.typ, 'text');
  assert.equal((await visa({ kalla: skriv('b.konstig', Buffer.from([1, 0, 2])) })).kod, 400);
  assert.equal((await visa({ kalla: path.join(K, 'saknas') })).kod, 400);
  assert.equal((await visa({})).kod, 400);
});

test('a question: asked, answered into the chat that asked, and only from the page', async () => {
  const logg = path.join(T, 'herdr.log'), lage = path.join(T, 'lage.json'), herdr = path.join(T, 'herdr');
  const satt = (d) => fs.writeFileSync(lage, JSON.stringify(d));
  // a herdr of our own: says who sits in the pane, and writes down what it is asked to type
  fs.writeFileSync(herdr, `#!${process.execPath}
const fs = require('fs'), d = JSON.parse(fs.readFileSync(${JSON.stringify(lage)}, 'utf8')), a = process.argv.slice(2);
if (a[1] === 'get') console.log(JSON.stringify(d.agent ? { result: { agent: d.agent } } : { error: { code: 'agent_not_found', message: 'x' } }));
else { if (d.fel) { console.log(JSON.stringify({ error: d.fel })); process.exit(1); } fs.appendFileSync(${JSON.stringify(logg)}, JSON.stringify(a) + '\\n'); console.log('{"result":{}}'); }
`, { mode: 0o755 });
  const claude = { agent: 'claude', agent_session: { value: 's1' }, terminal_id: 't1' }, chatt = { ruta: 'w1:p1', agent: 'claude', session: 's1', terminal: 't1', herdr };
  const f = skriv('fraga/index.html', '<h1 data-val="B">hej</h1>'), fraga = { text: 'Vilken?', val: ['A', 'B'], chatt };
  for (const fel of [{ ...fraga, val: ['A'] }, { ...fraga, val: ['A', 'A'] }, { ...fraga, text: ' ' }, { ...fraga, chatt: {} }]) assert.equal((await visa({ kalla: f, fraga: fel })).kod, 400);
  const p = (await visa({ kalla: f, fraga })).post;
  const { id: fid, ...synligt } = p.fraga;
  assert.deepEqual(synligt, { text: 'Vilken?', val: ['A', 'B'], svar: null }, 'where the answer goes stays in the server');
  const sida = await (await fetch(p.versioner[0].url)).text();
  assert.match(sida, /^<h1 data-val="B">hej<\/h1>\n<script>/); assert.ok(sida.includes(`'${S}'`));

  const svara = async (d, h = { Origin: S }) => { const r = await post('/api/svara', { id: p.id, fraga: fid, ...d }, h); return { kod: r.status, ...(await r.json()) }; };
  satt({ agent: claude });
  assert.equal((await svara({ val: 'B' }, {})).kod, 403, 'a program without a page'); assert.equal((await svara({ val: 'B' }, { Origin: I })).kod, 403, 'what is shown');
  assert.equal((await svara({ val: 'C' })).kod, 400);
  satt({ agent: null }); assert.match((await svara({ val: 'B' })).fel, /inte öppen längre/);
  satt({ agent: { ...claude, agent_session: { value: 's2' } } }); assert.match((await svara({ val: 'B' })).fel, /inte öppen längre/);
  satt({ agent: { ...claude, terminal_id: 't2' } }); assert.match((await svara({ val: 'B' })).fel, /inte öppen längre/);
  assert.match((await svara({ val: 'B', fraga: 'en annan' })).fel, /finns inte längre/);
  satt({ agent: claude, fel: { code: 'agent_blocked', message: 'x' } }); assert.match((await svara({ val: 'B' })).fel, /Svara där först/);
  assert.equal(fs.existsSync(logg), false, 'nothing went'); assert.equal((await lista()).find((q) => q.id === p.id).fraga.svar, null);

  satt({ agent: claude });
  const s = await svara({ val: 'B', kommentar: ' större\ntext\u001b[A ' });
  assert.equal(s.kod, 200); assert.equal(s.post.fraga.svar.val, 'B');
  assert.deepEqual(JSON.parse(fs.readFileSync(logg, 'utf8')), ['agent', 'prompt', 'w1:p1', 'Mitt val i PreV på frågan "Vilken?": B. Kommentar: större text [A']);
  const annan = (await visa({ kalla: f, fraga })).post;
  assert.equal(annan.id, p.id); assert.equal(annan.fraga.svar, null); assert.notEqual(annan.versioner[0].url, p.versioner[0].url, 'the page is loaded anew');
  assert.match((await svara({ val: 'B' })).fel, /finns inte längre/, 'an answer to the question before it');
  const igen = (await visa({ kalla: f })).post;
  assert.equal(igen.id, p.id); assert.equal(igen.fraga, undefined, 'shown again without a question');
  assert.equal(await (await fetch(igen.versioner[0].url)).text(), '<h1 data-val="B">hej</h1>');
  assert.equal((await svara({ val: 'B' })).kod, 400);
});

test('the helper in Windows: gets the order, gives the answer, and is let in only with the key and the right version', async () => {
  const { version } = await (await fetch(`${S}/api/status`)).json(), h = { 'X-Nyckel': nyckel };
  const order = async (vaxla) => (await post('/api/fonster', { vaxla })).json();
  assert.deepEqual(await order(true), { hjalpare: false });
  assert.equal((await post('/api/fonster', {}, { 'X-Nyckel': 'x' })).status, 403);
  assert.equal((await fetch(`${S}/api/hjalpare?v=${version}`)).status, 403);
  assert.equal((await fetch(`${S}/api/hjalpare?v=gammal`, { headers: h })).status, 409);
  const av = new AbortController(), r = await fetch(`${S}/api/hjalpare?v=${version}`, { headers: h, signal: av.signal });
  const las = r.body.pipeThrough(new TextDecoderStream()).getReader();
  assert.equal((await las.read()).value, '\n');
  const svar = order(true), rad = JSON.parse((await las.read()).value);
  assert.equal(rad.vaxla, true);
  await post('/api/hjalpare', { id: rad.id, svar: { ok: true, minimerat: true } });
  assert.deepEqual(await svar, { ok: true, minimerat: true });
  // two at once: the second is not given before the first is done, and one that is under way when the helper goes is an error
  const ett = order(true), tva = order(false), forsta = JSON.parse((await las.read()).value);
  assert.equal(forsta.vaxla, true);
  assert.equal((await (await post('/api/hjalpare', { slut: true }, h)).json()).ok, false, 'may not leave now');
  await post('/api/hjalpare', { id: forsta.id, svar: { ok: true } });
  assert.deepEqual(await ett, { ok: true }); assert.equal(JSON.parse((await las.read()).value).vaxla, false);
  av.abort(); assert.equal((await tva).ok, false); await sov(100);
  assert.deepEqual(await order(false), { hjalpare: false });
});

test('parts of a film can be asked for', async () => {
  const { post: p } = await visa({ kalla: skriv('f.mp4', '0123456789') });
  const g = (r) => fetch(p.versioner[0].url, { headers: { Range: r } });
  let r = await g('bytes=2-4'); assert.equal(r.status, 206); assert.equal(await r.text(), '234'); assert.equal(r.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await (await g('bytes=-3')).text(), '789'); assert.equal(await (await g('bytes=8-')).text(), '89');
  assert.equal((await g('bytes=20-')).status, 416);
});

test('other pages in the browser get nothing done', async () => {
  const f = path.join(K, 'a.png');
  assert.equal((await post('/api/visa', { kalla: f }, { 'X-Nyckel': 'fel' })).status, 403);
  assert.equal((await post('/api/visa', { kalla: f }, { Origin: I })).status, 403);
  assert.equal((await post('/api/ta-bort', { id: 'x' }, { 'X-PreV': '' })).status, 403);
  assert.equal((await ra(PORT, '/api/lista', { Host: 'ond.se' })).kod, 403);
  assert.equal((await ra(PORT + 1, '/i/a/1/a', { Host: 'ond.se:4971' })).kod, 403);
  assert.equal((await ra(PORT + 1, '/i/a/1/a', { Host: `127.0.0.1:${PORT + 1}` }, 'POST')).kod, 405);
  assert.equal((await fetch(`${S}/api/lista`, { method: 'OPTIONS' })).headers.get('access-control-allow-origin'), null);
  for (const v of ['/../server.mjs', '/%2e%2e/server.mjs', '/..%2fserver.mjs']) assert.equal((await ra(PORT, v, { Host: `127.0.0.1:${PORT}` })).kod, 404, v);
});

test('seen, removed, and everything still there after a restart', async () => {
  const [p, q] = await lista();
  assert.equal((await post('/api/last', { id: p.id })).status, 200);
  assert.equal((await post('/api/ta-bort', { id: q.id })).status, 200);
  assert.equal((await post('/api/ta-bort', { id: '../..' })).status, 404);
  assert.equal(fs.existsSync(path.join(DATA, 'poster', q.id)), false);
  const fore = await lista();
  assert.equal(fore.find((x) => x.id === p.id).olast, false);
  await stopp(); await start();
  assert.deepEqual((await lista()).map((x) => [x.id, x.olast, x.versioner.length]), fore.map((x) => [x.id, x.olast, x.versioner.length]));
  assert.equal(fs.statSync(path.join(DATA, 'nyckel')).mode & 0o777, 0o600);
});

// Astra's review of 2026-12-30, each fault as it was shown.
const lagerI = async (n, dir = path.join(T, n)) => { const l = new Lager(dir); await l.ladda(); return l; };
const mapp = (l, id) => fs.readdirSync(path.join(l.dir, id)).filter((x) => /^\d+$/.test(x)).sort();
const titta = async (l, n = 4) => { for (let i = 0; i < n; i++) await l.titta(); };

test('a stopping server takes nothing more and finishes what it saves', async () => {
  const l = await lagerI('stopp'); const f = skriv('stopp.txt', 'a');
  const forst = l.visa({ kalla: f }); const klar = l.stoppa(); const sen = l.visa({ kalla: f });
  await assert.rejects(sen, /startar om/); await klar;
  assert.equal((await forst).post.versioner.length, 1);
  assert.equal((await lagerI('stopp')).lista().length, 1);
});

test('an old version is thrown away only when the new list is saved', async () => {
  const l = await lagerI('gallra'); const f = skriv('g.txt', '1'); const fore = GRANS.versioner; GRANS.versioner = 1;
  try {
    const { post: p } = await l.visa({ kalla: f }); const sparr = path.join(l.dir, p.id, 'post.json.ny');
    fs.mkdirSync(sparr); fs.writeFileSync(f, '22');
    await assert.rejects(l.visa({ kalla: f }));
    assert.deepEqual(mapp(l, p.id), ['1']); assert.deepEqual(l.lista()[0].versioner.map((v) => v.nr), [1]);
    fs.rmdirSync(sparr);
    await l.visa({ kalla: f }); assert.deepEqual(mapp(l, p.id), ['2']);
  } finally { GRANS.versioner = fore; }
});

test('the own store and hidden files behind links never come along', async () => {
  skriv('sjalv/index.html', 'x'); skriv('sjalv/.test', 'hemligt'); fs.symlinkSync('.test', path.join(K, 'sjalv/alias'));
  const l = await lagerI('', path.join(K, 'sjalv/data'));
  const { post: p } = await l.visa({ kalla: path.join(K, 'sjalv') });
  await titta(l, 8);
  assert.equal(l.lista()[0].versioner.length, 1);
  assert.deepEqual(fs.readdirSync(path.join(l.dir, p.id, '1')), ['index.html']);
  await assert.rejects(l.visa({ kalla: path.join(l.dir, p.id, 'post.json') }), /egen mapp/);
  const h = skriv('sjalv/s.html', '<img src="alias">'); const q = await l.visa({ kalla: h });
  assert.deepEqual(fs.readdirSync(path.join(l.dir, q.post.id, '1')), ['s.html']);
});

test('a source that changes while it is copied is copied again, and a failed copy is tried again', async () => {
  const l = await lagerI('mitt'); const a = skriv('mitt/index.html', 'v1'), z = skriv('mitt/z.txt', 'v1');
  const riktig = fsp.copyFile; let n = 0;
  try {
    fsp.copyFile = async (...x) => { await riktig(...x); if (!n++) { fs.writeFileSync(a, 'v2-'); fs.writeFileSync(z, 'v2-'); } };
    const { post: p } = await l.visa({ kalla: path.join(K, 'mitt') });
    for (const f of ['index.html', 'z.txt']) assert.equal(fs.readFileSync(path.join(l.dir, p.id, '1', f), 'utf8'), 'v2-');
    fs.writeFileSync(z, 'v3--'); n = 0;
    fsp.copyFile = async (...x) => { if (!n++) throw Object.assign(new Error('x'), { code: 'EBUSY' }); return riktig(...x); };
    await titta(l, 5);
    assert.equal(l.lista()[0].versioner.length, 2);
  } finally { fsp.copyFile = riktig; }
});

test('a picture that the page names comes along when it is made later', async () => {
  const l = await lagerI('sen'); const { post: p } = await l.visa({ kalla: skriv('sen/a.html', '<img src="later.png">') });
  await titta(l); assert.equal(l.lista()[0].versioner.length, 1);
  skriv('sen/later.png', 'x'); await titta(l);
  assert.deepEqual(fs.readdirSync(path.join(l.dir, p.id, '2')).sort(), ['a.html', 'later.png']);
});

test('one fixed name for an address and a file gives two posts', async () => {
  const l = await lagerI('namn'); const kalla = skriv('n.txt', 'x');
  await l.visa({ kalla, namn: 'x' }); await l.visa({ adress: 'http://localhost:3000', namn: 'x' }); await l.visa({ kalla, namn: 'x' });
  assert.deepEqual(l.lista().map((p) => p.typ).sort(), ['adress', 'text']);
});

test('å in two pieces stays å, and HEAD for the events is answered', async () => {
  const b = Buffer.from(JSON.stringify({ kalla: skriv('å.txt', 'x'), titel: 'å' })); const i = b.lastIndexOf(0xc3) + 1;
  const svar = await new Promise((ok) => {
    const s = net.connect(PORT, '127.0.0.1'); let u = ''; s.on('data', (d) => { u += d; }); s.on('close', () => ok(u));
    s.write(`POST /api/visa HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nX-PreV: 1\r\nX-Nyckel: ${nyckel}\r\nConnection: close\r\nContent-Length: ${b.length}\r\n\r\n`);
    s.write(b.subarray(0, i)); setTimeout(() => s.write(b.subarray(i)), 100);
  });
  assert.match(svar, /"titel":"å"/);
  assert.equal((await ra(PORT, '/api/handelser', { Host: `127.0.0.1:${PORT}` }, 'HEAD')).kod, 404);
});

test('second review: a source turned into a link to the store, and a clean-up that fails', async () => {
  const l = await lagerI('andra'); const f = skriv('lank/l.txt', 'a'); const { post: p } = await l.visa({ kalla: f });
  fs.rmSync(f); fs.symlinkSync(path.join(l.dir, p.id, 'post.json'), f);
  await titta(l); assert.equal(l.lista()[0].versioner.length, 1);
  const g = skriv('lank/g.txt', '1'); const { post: q } = await l.visa({ kalla: g });
  const riktig = fsp.rm, fore = GRANS.versioner; GRANS.versioner = 1;
  try {
    fs.writeFileSync(g, '22');
    fsp.rm = async (m, o) => { if (m.endsWith(`${q.id}/1`)) throw Object.assign(new Error('x'), { code: 'EBUSY' }); return riktig(m, o); };
    await l.visa({ kalla: g });
    assert.deepEqual(l.lista().find((x) => x.id === q.id).versioner.map((v) => v.nr), [2]);
  } finally { fsp.rm = riktig; GRANS.versioner = fore; }
  const l2 = await lagerI('andra');
  assert.deepEqual(l2.lista().find((x) => x.id === q.id).versioner.map((v) => v.nr), [2]); assert.deepEqual(mapp(l2, q.id), ['2']);
});
