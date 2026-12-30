// The store: a post per shown thing, with a copy of every version. The source files are only ever read.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

export const GRANS = {
  filer: 3000, mapp: 200e6, fil: 1e9, // one shown thing
  versioner: 30, postBytes: 1e9, // kept per post
  poster: 200, allaBytes: 4e9, // kept in all
  levande: 15, levandeMs: 12 * 3600e3, // which sources are watched
};

const TYPER = {
  bild: 'png jpg jpeg gif webp avif svg bmp ico',
  sida: 'html htm',
  pdf: 'pdf',
  film: 'mp4 webm mov m4v',
  ljud: 'mp3 wav ogg m4a flac',
  modell3d: 'glb gltf stl obj',
};
const TYP = Object.fromEntries(Object.entries(TYPER).flatMap(([t, l]) => l.split(' ').map((e) => [e, t])));
const HOPPA = new Set(['node_modules', '__pycache__']);
const slut = (f) => path.extname(f).slice(1).toLowerCase();
const inom = (rot, f) => f === rot || f.startsWith(rot.endsWith(path.sep) ? rot : rot + path.sep);
/** May this file (its real path) come along from the shown root? Never hidden ones, never the store's own folder. */
const far = (rot, real, eget) => inom(rot, real) && !inom(eget, real) && !path.relative(rot, real).split(path.sep).some((d) => d.startsWith('.'));

export class VisaFel extends Error {}

async function arText(fil) {
  const h = await fsp.open(fil);
  try {
    const b = Buffer.alloc(8192);
    const { bytesRead } = await h.read(b, 0, b.length, 0);
    return !b.subarray(0, bytesRead).includes(0);
  } finally { await h.close(); }
}

export async function typFor(fil) {
  const t = TYP[slut(fil)];
  if (t) return t;
  if (await arText(fil)) return 'text';
  throw new VisaFel(`Filtypen .${slut(fil) || '?'} går inte att visa: ${fil}`);
}

/** Every file of a folder as { rel, abs, size, mtime }, without hidden ones, node_modules and links that lead out of it. */
async function filerIMapp(rot, eget) {
  const ut = [];
  let bytes = 0;
  const besokta = new Set();
  const ga = async (dir, rel) => {
    const real = await fsp.realpath(dir);
    if (besokta.has(real)) return;
    besokta.add(real);
    for (const n of (await fsp.readdir(dir)).sort()) {
      if (n.startsWith('.') || HOPPA.has(n)) continue;
      const abs = path.join(dir, n), r = rel ? `${rel}/${n}` : n;
      let s;
      try {
        const real = await fsp.realpath(abs);
        if (!far(rot, real, eget) || path.relative(rot, real).split(path.sep).some((d) => HOPPA.has(d))) continue;
        s = await fsp.stat(abs);
      } catch { continue; }
      if (s.isDirectory()) await ga(abs, r);
      else if (s.isFile()) {
        ut.push({ rel: r, abs, size: s.size, mtime: s.mtimeMs });
        bytes += s.size;
        if (ut.length > GRANS.filer || bytes > GRANS.mapp) {
          throw new VisaFel(`Mappen är för stor att visa (högst ${GRANS.filer} filer och ${GRANS.mapp / 1e6} MB). Visa den byggda sidan i stället, till exempel dist/: ${rot}`);
        }
      }
    }
  };
  await ga(rot, '');
  return ut;
}

const REF = {
  html: [/\b(?:src|href|poster|data)\s*=\s*["']([^"']+)["']/gi, /\bsrcset\s*=\s*["']([^"']+)["']/gi, /url\(\s*["']?([^"')]+)["']?\s*\)/gi, /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g],
  css: [/url\(\s*["']?([^"')]+)["']?\s*\)/gi, /@import\s+["']([^"']+)["']/gi],
  js: [/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g],
  gltf: [/"uri"\s*:\s*"([^"]+)"/g],
};
REF.htm = REF.html; REF.mjs = REF.js; REF.svg = REF.html;

/** A file and what it points to beside or below it (a page's pictures, styles and scripts). What is not there yet has `saknas`. */
async function filMedRef(fil, eget) {
  const rot = path.dirname(fil);
  const ut = new Map();
  let bytes = 0;
  const ga = async (abs) => {
    const rel = path.relative(rot, abs).split(path.sep).join('/');
    if (ut.has(rel) || ut.size >= GRANS.filer) return;
    let s;
    try { s = await fsp.stat(abs); } catch (e) { if (abs === fil) throw e; return; }
    if (!s.isFile()) return;
    bytes += s.size;
    if (bytes > GRANS.fil) throw new VisaFel(`För stor att visa (över ${GRANS.fil / 1e9} GB): ${fil}`);
    ut.set(rel, { rel, abs, size: s.size, mtime: s.mtimeMs });
    const monster = REF[slut(abs)];
    if (!monster || s.size > 20e6) return;
    const text = await fsp.readFile(abs, 'utf8');
    for (const re of monster) for (const m of text.matchAll(re)) {
      const lista = re.source.includes('srcset') ? m[1].split(',').map((d) => d.trim().split(/\s+/)[0]) : [m[1]];
      for (let r of lista) {
        r = r.split(/[?#]/)[0];
        if (!r || /^[a-z][a-z0-9+.-]*:/i.test(r) || r.startsWith('//')) continue;
        try { r = decodeURIComponent(r); } catch { continue; }
        if (r.endsWith('/')) continue;
        const mal = r.startsWith('/') ? path.join(rot, r) : path.resolve(path.dirname(abs), r);
        if (!far(rot, mal, eget)) continue;
        let real;
        try { real = await fsp.realpath(mal); } catch {
          const rel = path.relative(rot, mal).split(path.sep).join('/');
          if (ut.size < GRANS.filer) ut.set(rel, { rel, abs: mal, size: -1, mtime: 0, saknas: true });
          continue;
        }
        if (far(rot, real, eget)) await ga(mal);
      }
    }
  };
  await ga(fil);
  return [...ut.values()];
}

const signatur = (filer) => filer.map((f) => `${f.rel}|${f.size}|${f.mtime}`).join('\n');
const signaturNu = async (filer) => {
  const ut = [];
  for (const f of filer) {
    try { const s = await fsp.stat(f.abs); ut.push({ ...f, size: s.size, mtime: s.mtimeMs }); } catch { ut.push({ ...f, size: -1, mtime: 0 }); }
  }
  return signatur(ut);
};

async function hashFil(fil) {
  const h = crypto.createHash('sha256');
  for await (const b of fs.createReadStream(fil)) h.update(b);
  return h.digest('hex');
}

export class Lager {
  constructor(dir, { innehall = '', vidAndring = () => {} } = {}) {
    this.dir = path.join(dir, 'poster');
    this.innehall = innehall;
    this.vidAndring = vidAndring;
    this.poster = new Map();
    this.sedda = new Map(); // id -> { filer, sig, vantar }
    this.ko = Promise.resolve();
    this.stoppad = false;
  }

  /** One change at a time. */
  iTur(gor) {
    if (this.stoppad) return Promise.reject(new VisaFel('PreV startar om, försök igen'));
    const p = this.ko.then(gor);
    this.ko = p.catch(() => {});
    return p;
  }

  /** Lets what is being saved finish and takes nothing more: only then may another server have the folder. */
  async stoppa() {
    this.stoppad = true;
    await this.ko;
  }

  async ladda() {
    await fsp.mkdir(this.dir, { recursive: true, mode: 0o700 });
    this.eget = path.dirname(await fsp.realpath(this.dir));
    for (const id of await fsp.readdir(this.dir)) {
      try {
        const p = JSON.parse(await fsp.readFile(path.join(this.dir, id, 'post.json'), 'utf8'));
        if (p.id !== id || !p.versioner.length) continue;
        this.poster.set(id, p);
        for (const n of await fsp.readdir(path.join(this.dir, id))) {
          if (/^\d+$/.test(n) && !p.versioner.some((v) => String(v.nr) === n)) await fsp.rm(path.join(this.dir, id, n), { recursive: true, force: true });
        }
      } catch { /* half written or foreign: left alone */ }
    }
  }

  async spara(p) {
    const f = path.join(this.dir, p.id, 'post.json');
    await fsp.writeFile(`${f}.ny`, JSON.stringify(p, null, 1), { mode: 0o600 });
    await fsp.rename(`${f}.ny`, f);
  }

  /** Saves a changed post. The folders of versions that fell away go only after that; if it cannot be saved, all is as before. */
  async #spara(p, fore) {
    const nr = (l) => new Set(l.map((v) => v.nr));
    const nu = nr(p.versioner), da = nr(fore.versioner);
    const bort = async (l) => { for (const n of l) await fsp.rm(path.join(this.dir, p.id, String(n)), { recursive: true, force: true }); };
    try { await this.spara(p); } catch (e) {
      Object.assign(p, fore);
      await bort([...nu].filter((n) => !da.has(n)));
      throw e;
    }
    await bort([...da].filter((n) => !nu.has(n))).catch(() => {}); // saved: a folder left behind goes at the next start
  }

  levande(p) {
    if (p.adress || Date.now() - p.visad > GRANS.levandeMs) return false;
    return [...this.poster.values()].filter((q) => !q.adress && q.visad > p.visad).length < GRANS.levande;
  }

  ut(p) {
    const { nyckel, nasta, visad, fraga, ...rest } = p;
    return {
      ...rest,
      ...(fraga ? { fraga: { id: fraga.id, text: fraga.text, val: fraga.val, svar: fraga.svar || null } } : {}),
      levande: this.levande(p),
      versioner: p.versioner.map(({ hash, ...v }) => ({
        ...v, url: p.adress || `${this.innehall}/i/${p.id}/${v.nr}/${v.namn.split('/').map(encodeURIComponent).join('/')}${fraga && p.typ === 'sida' ? `?fraga=${fraga.id}` : ''}`, // another address: the page is served another way
      })),
    };
  }

  lista() { return [...this.poster.values()].sort((a, b) => b.andrad - a.andrad).map((p) => this.ut(p)); }

  visa(onskan) { return this.iTur(() => this.#visa(onskan)); }

  async #visa({ kalla, adress, titel, namn, space = '', flik = '', fraga = null }) {
    const nu = Date.now();
    let las = null;
    if (adress) {
      let u;
      try { u = new URL(adress); } catch { throw new VisaFel(`Ingen riktig adress: ${adress}`); }
      if (!/^https?:$/.test(u.protocol)) throw new VisaFel('Adressen måste börja med http:// eller https://');
      adress = u.href;
    } else {
      if (typeof kalla !== 'string' || !path.isAbsolute(kalla)) throw new VisaFel('Ingen fil angiven');
      try { kalla = await fsp.realpath(kalla); } catch { throw new VisaFel(`Finns inte: ${kalla}`); }
      las = await this.#las(kalla);
    }
    const nyckel = namn ? `namn:${adress ? 'adress' : 'fil'}:${space}/${flik}/${namn}` : (adress || kalla);
    let p = [...this.poster.values()].find((q) => q.nyckel === nyckel);
    const ny = !p;
    if (ny) {
      p = { id: crypto.randomBytes(9).toString('base64url'), nyckel, skapad: nu, nasta: 1, versioner: [] };
      await fsp.mkdir(path.join(this.dir, p.id), { recursive: true, mode: 0o700 });
    }
    const fore = { fraga: undefined, ...p, versioner: [...p.versioner] };
    const typ = adress ? 'adress' : las.typ;
    Object.assign(p, {
      titel: titel || (ny || p.kalla !== (kalla || null) || p.adress !== (adress || null) ? null : p.titel)
        || namn || (adress ? adress.replace(/^https?:\/\//, '').replace(/\/$/, '') : path.basename(kalla)),
      typ, space, flik, kalla: kalla || null, adress: adress || null, visad: nu, andrad: nu, olast: true,
      fraga: fraga ? { ...fraga, id: crypto.randomUUID(), svar: null } : undefined, // shown again without a question: the old one is no longer asked
    });
    let nyVersion = false;
    try {
      if (adress) {
        if (p.versioner.at(-1)?.namn !== adress) { p.versioner = [{ nr: p.nasta++, tid: nu, namn: adress, storlek: 0 }]; nyVersion = true; }
      } else nyVersion = await this.#nyVersion(p, las);
      await this.#spara(p, fore);
    } catch (e) {
      if (ny) await fsp.rm(path.join(this.dir, p.id), { recursive: true, force: true });
      else Object.assign(p, fore);
      throw e;
    }
    this.poster.set(p.id, p);
    if (las) this.sedda.set(p.id, { filer: las.filer, sig: signatur(las.filer), vantar: null });
    await this.#stada(p.id);
    this.vidAndring('andrat', { id: p.id, skal: ny ? 'ny' : 'version' });
    this.vidAndring('visa', { id: p.id });
    return { post: this.ut(p), ny, nyVersion };
  }

  async #las(kalla) {
    if (inom(this.eget, await fsp.realpath(kalla)) || kalla === '/') throw new VisaFel('PreV:s egen mapp kan inte visas');
    const s = await fsp.stat(kalla);
    if (s.isDirectory()) {
      const filer = await filerIMapp(kalla, this.eget);
      if (!filer.some((f) => f.rel === 'index.html')) throw new VisaFel(`Mappen har ingen index.html. Ange vilken fil som ska visas: ${kalla}`);
      return { typ: 'sida', filer, namn: 'index.html' };
    }
    if (!s.isFile()) throw new VisaFel(`Varken fil eller mapp: ${kalla}`);
    return { typ: await typFor(kalla), filer: await filMedRef(kalla, this.eget), namn: path.basename(kalla) };
  }

  /** Copies the source as it is now; false when it is the same as the last version. Fills in `las` anew if the source changed meanwhile. */
  async #nyVersion(p, las, stilla = false) {
    const nr = p.nasta;
    const mal = path.join(this.dir, p.id, String(nr));
    const rensa = () => fsp.rm(mal, { recursive: true, force: true });
    let hash, storlek;
    for (let forsok = 1; ; forsok++) {
      const h = crypto.createHash('sha256');
      storlek = 0;
      try {
        await rensa();
        for (const f of las.filer) {
          if (f.saknas) continue;
          const till = path.join(mal, f.rel);
          await fsp.mkdir(path.dirname(till), { recursive: true, mode: 0o700 });
          await fsp.copyFile(f.abs, till);
          await fsp.chmod(till, 0o600);
          storlek += (await fsp.stat(till)).size;
          h.update(`${f.rel}\0${await hashFil(till)}\n`);
        }
        // Half of one build and half of the next is no version. After three tries `prev` shows what there is, and the watcher
        // (`stilla`) waits: it takes the whole when the source is still.
        const hel = await signaturNu(las.filer) === signatur(las.filer);
        if (hel || (forsok === 3 && !stilla)) { hash = h.digest('hex'); break; }
        if (forsok === 3) throw new VisaFel('Källan ändras hela tiden');
        await new Promise((k) => setTimeout(k, 200));
        Object.assign(las, await this.#las(p.kalla));
      } catch (e) {
        await rensa();
        throw e.code ? new VisaFel(`Gick inte att läsa: ${e.path || p.kalla} (${e.code})`) : e;
      }
    }
    const { typ, namn } = las;
    const forra = p.versioner.at(-1);
    if (forra && forra.hash === hash && forra.namn === namn) { await rensa(); return false; }
    p.typ = typ;
    p.nasta = nr + 1;
    p.versioner = [...p.versioner, { nr, tid: Date.now(), namn, storlek, hash }];
    const summa = () => p.versioner.reduce((n, v) => n + v.storlek, 0);
    while (p.versioner.length > 1 && (p.versioner.length > GRANS.versioner || summa() > GRANS.postBytes)) p.versioner.shift();
    return true;
  }

  async #stada(behall) {
    const alla = [...this.poster.values()].sort((a, b) => b.andrad - a.andrad);
    let bytes = 0;
    for (const [i, p] of alla.entries()) {
      bytes += p.versioner.reduce((n, v) => n + v.storlek, 0);
      if (p.id !== behall && (i >= GRANS.poster || bytes > GRANS.allaBytes)) await this.#bort(p.id);
    }
  }

  async #bort(id) {
    this.poster.delete(id);
    this.sedda.delete(id);
    await fsp.rm(path.join(this.dir, id), { recursive: true, force: true });
    this.vidAndring('andrat', { id, skal: 'borta' });
  }

  taBort(id) { return this.iTur(async () => { if (!this.poster.has(id)) return false; await this.#bort(id); return true; }); }

  last(id) {
    return this.iTur(async () => {
      const p = this.poster.get(id);
      if (!p) return false;
      if (p.olast) { p.olast = false; await this.#spara(p, { ...p, olast: true }); this.vidAndring('andrat', { id, skal: 'last' }); }
      return true;
    });
  }

  /** The user's answer to one question (`fragaId`: the same thing may have been shown again with another). `skicka(fraga, val, kommentar)` takes it to the chat; only what came there is saved as answered. */
  svara(id, fragaId, val, kommentar, skicka) {
    return this.iTur(async () => {
      const p = this.poster.get(id);
      if (!p?.fraga || p.fraga.id !== fragaId) throw new VisaFel('Frågan finns inte längre');
      if (!p.fraga.val.includes(val)) throw new VisaFel('Alternativet finns inte');
      await skicka(p.fraga, val, kommentar);
      const fore = { ...p };
      p.fraga = { ...p.fraga, svar: { val, kommentar, tid: Date.now() } };
      p.olast = false;
      try { await this.#spara(p, fore); } finally { this.vidAndring('andrat', { id, skal: 'svar' }); }
      return this.ut(p);
    });
  }

  /** Looks once at every watched source. A change is taken in when the source has been still for one look. */
  async titta() {
    for (const p of [...this.poster.values()]) {
      if (!this.levande(p)) continue;
      try {
        let s = this.sedda.get(p.id);
        const mapp = p.versioner.at(-1).namn === 'index.html' && (await fsp.stat(p.kalla)).isDirectory();
        const sig = mapp ? signatur(await filerIMapp(p.kalla, this.eget)) : s ? await signaturNu(s.filer) : null;
        if (s && sig === s.sig) { s.vantar = null; continue; }
        if (s && sig !== s.vantar) { s.vantar = sig; continue; }
        await this.iTur(async () => {
          if (!this.poster.has(p.id)) return;
          const las = await this.#las(p.kalla);
          const fore = { ...p, versioner: [...p.versioner] };
          const ny = await this.#nyVersion(p, las, true);
          if (ny) { p.andrad = Date.now(); p.olast = true; await this.#spara(p, fore); }
          this.sedda.set(p.id, { filer: las.filer, sig: signatur(las.filer), vantar: null });
          if (!ny) return;
          await this.#stada(p.id);
          this.vidAndring('andrat', { id: p.id, skal: 'version' });
        });
      } catch { /* the source is away or half written: the last version stays, next look tries again */ }
    }
  }

  /** The file behind a content address, or null. Only files in a version that is still in the list. */
  async fil(id, nr, rel) {
    const p = this.poster.get(id);
    if (!p || p.adress || !p.versioner.some((v) => String(v.nr) === nr)) return null;
    const rot = path.join(this.dir, id, nr);
    let f = path.resolve(rot, rel || '.');
    if (!inom(rot, f)) return null;
    try {
      let s = await fsp.stat(f);
      if (s.isDirectory()) { f = path.join(f, 'index.html'); s = await fsp.stat(f); }
      return s.isFile() ? { fil: f, size: s.size, fraga: !!p.fraga } : null;
    } catch { return null; }
  }
}
