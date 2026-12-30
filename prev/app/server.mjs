// The server: the page with its API on one port, what the chats show on the next. See docs/teknik.md.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { Lager, VisaFel } from './lager.mjs';
import { PORT, DATA, kodVersion, lasNyckel } from './gemensamt.mjs';

const HAR = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.join(HAR, 'web');
const SIDA = `http://127.0.0.1:${PORT}`;
const INNEHALL = `http://127.0.0.1:${PORT + 1}`;
const VERSION = kodVersion();

const MIME = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon',
  pdf: 'application/pdf', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', stl: 'model/stl', wasm: 'application/wasm', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf',
};
const mime = (f) => MIME[path.extname(f).slice(1).toLowerCase()] || 'text/plain; charset=utf-8';
const vardOk = (req, port) => [`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host);

let NYCKEL, arRedo;
const redo = new Promise((k) => { arRedo = k; });
const klienter = new Set();
const sand = (event, data) => { for (const r of klienter) r.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
const lager = new Lager(DATA, { innehall: INNEHALL, vidAndring: sand });

const svar = (res, kod, data) => {
  res.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
};

async function skickaFil(req, res, fil, size, huvuden) {
  const h = { 'Content-Type': mime(fil), 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', ...huvuden };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0, slut = size - 1, kod = 200;
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = Number(m[1]); if (m[2]) slut = Math.min(slut, Number(m[2])); } else start = Math.max(0, size - Number(m[2]));
    if (start > slut) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    kod = 206;
    h['Content-Range'] = `bytes ${start}-${slut}/${size}`;
  }
  h['Content-Length'] = size ? slut - start + 1 : 0;
  res.writeHead(kod, h);
  if (req.method === 'HEAD' || !size) return res.end();
  await pipeline(fs.createReadStream(fil, { start, end: slut }), res);
}

async function kropp(req) {
  let s = '';
  req.setEncoding('utf8');
  for await (const b of req) { s += b; if (s.length > 1e5) throw new VisaFel('För mycket data'); }
  const d = JSON.parse(s || '{}');
  if (!d || typeof d !== 'object') throw new VisaFel('Fel form på data');
  return d;
}
const text = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : undefined);

const CSP = [
  "default-src 'self'", "style-src 'self' 'unsafe-inline'", `img-src 'self' data: blob: ${INNEHALL}`, `media-src 'self' ${INNEHALL}`,
  `connect-src 'self' data: blob: ${INNEHALL}`, 'frame-src http: https:', "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

async function sidan(req, res) {
  await redo;
  if (!vardOk(req, PORT)) return svar(res, 403, { fel: 'Fel värd' });
  const { pathname } = new URL(req.url, SIDA);
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (pathname === '/api/status') return svar(res, 200, { app: 'prev', version: VERSION, klienter: klienter.size, innehall: INNEHALL });
    if (pathname === '/api/lista') return svar(res, 200, { poster: lager.lista() });
    if (pathname === '/api/handelser' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      res.write('retry: 1500\n\n');
      klienter.add(res);
      return void res.on('close', () => klienter.delete(res));
    }
    if (pathname.startsWith('/api/')) return svar(res, 404, { fel: 'Finns inte' });
    const f = path.join(WEB, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!f.startsWith(WEB + path.sep)) return svar(res, 404, { fel: 'Finns inte' });
    const s = await fsp.stat(f).catch(() => null);
    if (!s?.isFile()) return svar(res, 404, { fel: 'Finns inte' });
    return skickaFil(req, res, f, s.size, { 'Content-Security-Policy': CSP, 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  }
  if (req.method !== 'POST') return svar(res, 405, { fel: 'Fel metod' });
  const fran = req.headers.origin;
  if (req.headers['x-prev'] !== '1' || (fran && fran !== `http://${req.headers.host}`)) return svar(res, 403, { fel: 'Nekad' });
  if (pathname === '/api/last' || pathname === '/api/ta-bort') {
    const { id } = await kropp(req);
    const ok = await (pathname === '/api/last' ? lager.last(String(id)) : lager.taBort(String(id)));
    return svar(res, ok ? 200 : 404, ok ? { ok } : { fel: 'Finns inte' });
  }
  const given = Buffer.from(String(req.headers['x-nyckel'] || ''));
  const ratt = Buffer.from(NYCKEL);
  if (given.length !== ratt.length || !crypto.timingSafeEqual(given, ratt)) return svar(res, 403, { fel: 'Nekad' });
  if (pathname === '/api/visa') {
    const d = await kropp(req);
    return svar(res, 200, await lager.visa({
      kalla: text(d.kalla, 4096), adress: text(d.adress, 4096), titel: text(d.titel), namn: text(d.namn), space: text(d.space), flik: text(d.flik),
    }));
  }
  if (pathname === '/api/avsluta') {
    if ((await kropp(req)).version !== VERSION) return svar(res, 409, { fel: 'En annan version' });
    svar(res, 200, { ok: true });
    return void stang();
  }
  return svar(res, 404, { fel: 'Finns inte' });
}

async function innehallet(req, res) {
  await redo;
  const nej = (kod) => { res.writeHead(kod, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(kod === 404 ? 'Finns inte' : 'Nekad'); };
  if (!vardOk(req, PORT + 1)) return nej(403);
  if (req.method !== 'GET' && req.method !== 'HEAD') return nej(405);
  const { pathname, search } = new URL(req.url, INNEHALL);
  const m = /^\/i\/([\w-]+)\/(\d+)\/(.*)$/.exec(pathname);
  if (!m) {
    // A built page often asks for /assets/x.js: send it on to the version the asking page lies in.
    const r = /^https?:\/\/[^/]+(\/i\/[\w-]+\/\d+)\//.exec(req.headers.referer || '');
    if (!r || pathname.startsWith('/i/')) return nej(404);
    res.writeHead(302, { Location: r[1] + pathname + search, 'Cache-Control': 'no-store' });
    return res.end();
  }
  const f = await lager.fil(m[1], m[2], decodeURIComponent(m[3]));
  if (!f) return nej(404);
  return skickaFil(req, res, f.fil, f.size, { 'Access-Control-Allow-Origin': SIDA });
}

const hantera = (gor) => (req, res) => gor(req, res).catch((e) => {
  if (e?.code === 'ERR_STREAM_PREMATURE_CLOSE') return;
  if (res.headersSent) return res.destroy();
  const vantat = e instanceof VisaFel || e instanceof SyntaxError || e instanceof URIError;
  if (!vantat) console.error(e);
  svar(res, vantat ? 400 : 500, { fel: e instanceof VisaFel ? e.message : vantat ? 'Trasig förfrågan' : 'Något gick fel i PreV' });
});

const servrar = [http.createServer(hantera(sidan)), http.createServer(hantera(innehallet))];
// The ports are held until the last save is done: they are what keeps a second server away from the folder.
let stanger = false;
async function stang() {
  if (stanger) return;
  stanger = true;
  await lager.stoppa();
  for (const r of klienter) r.end();
  setTimeout(() => process.exit(0), 100); // lets the last answers out
}
process.on('SIGTERM', stang);
process.on('SIGINT', stang);

const lyssna = (s, port) => new Promise((ok, nej) => { s.once('error', nej); s.listen(port, '127.0.0.1', ok); });
try {
  // The ports first: whoever holds them owns the data folder.
  await lyssna(servrar[0], PORT);
  await lyssna(servrar[1], PORT + 1);
} catch (e) {
  console.error(e.code === 'EADDRINUSE' ? `Port ${e.port} är upptagen` : e);
  process.exit(1);
}
await fsp.mkdir(DATA, { recursive: true, mode: 0o700 });
NYCKEL = lasNyckel(true);
await lager.ladda();
arRedo();
setInterval(() => { for (const r of klienter) r.write(': \n\n'); }, 20e3).unref();
// Looks once a second, but uses at most a twentieth of the time: a big folder is looked at less often.
(async () => {
  for (let paus = 1000; ;) {
    await new Promise((k) => setTimeout(k, paus));
    const start = performance.now();
    await lager.titta();
    paus = Math.max(1000, 20 * (performance.now() - start));
  }
})();
console.log(`PreV ${SIDA}`);
