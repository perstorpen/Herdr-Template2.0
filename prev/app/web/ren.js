// Pure functions of the page: grouping, times, sizes and the Markdown reader. No DOM here, so that node can test them.

const TYPER = {
  bild: 'png jpg jpeg gif webp avif svg bmp ico', sida: 'html htm', pdf: 'pdf', film: 'mp4 webm mov m4v',
  ljud: 'mp3 wav ogg m4a flac', modell3d: 'glb gltf stl obj',
};
export const TYPNAMN = { bild: 'Bild', sida: 'Sida', pdf: 'PDF', film: 'Film', ljud: 'Ljud', modell3d: '3D-modell', text: 'Text', adress: 'Adress' };

export const andelse = (namn) => /\.([a-z0-9]+)$/i.exec(namn || '')?.[1].toLowerCase() || '';

/** The kind of one version: a post kept under one name may have been a picture first and a page later. */
export function typAv(post, version) {
  if (post.typ === 'adress') return 'adress';
  const e = andelse(version?.namn);
  for (const [t, l] of Object.entries(TYPER)) if (l.split(' ').includes(e)) return t;
  return version === post.versioner.at(-1) ? post.typ : 'text';
}

/** [{ namn, poster }], one list per space (Codex and the chats together), what changed last first on both levels. */
export function gruppera(poster) {
  const ut = [];
  for (const p of [...poster].sort((a, b) => b.andrad - a.andrad)) {
    const sn = p.space || 'Övrigt';
    let s = ut.find((x) => x.namn === sn);
    if (!s) ut.push(s = { namn: sn, poster: [] });
    s.poster.push(p);
  }
  return ut;
}
/** Who showed it, for the row under the space's heading: the tab's name, without the space's name first in it ("Shop Building" → "Building"). */
export function vem(p) {
  const f = (p.flik || '').trim(), s = (p.space || '').trim();
  return s && f.toLowerCase().startsWith(`${s.toLowerCase()} `) ? f.slice(s.length).trim() : f;
}

const tva = (n) => String(n).padStart(2, '0');
const MANAD = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
const dygn = (d) => Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() / 864e5);
export const klocka = (ms) => { const d = new Date(ms); return `${tva(d.getHours())}:${tva(d.getMinutes())}`; };

/** Short, for the list: "nu", "4 min", "08:14", "i går", "28 dec", "28 dec 2025". */
export function kortTid(ms, nu = Date.now()) {
  const d = new Date(ms), n = new Date(nu), alder = nu - ms;
  if (alder < 60e3) return 'nu';
  if (alder < 3600e3) return `${Math.floor(alder / 60e3)} min`;
  const dagar = dygn(n) - dygn(d);
  if (dagar <= 0) return klocka(ms);
  if (dagar === 1) return 'i går';
  const s = `${d.getDate()} ${MANAD[d.getMonth()]}`;
  return d.getFullYear() === n.getFullYear() ? s : `${s} ${d.getFullYear()}`;
}

/** For a version: "08:14:09" today, "i går 08:14", "28 dec 08:14". Seconds, as versions often come close together. */
export function versionsTid(ms, nu = Date.now()) {
  const d = new Date(ms), n = new Date(nu), dagar = dygn(n) - dygn(d);
  if (dagar <= 0) return `${klocka(ms)}:${tva(d.getSeconds())}`;
  if (dagar === 1) return `i går ${klocka(ms)}`;
  return `${d.getDate()} ${MANAD[d.getMonth()]}${d.getFullYear() === n.getFullYear() ? '' : ` ${d.getFullYear()}`} ${klocka(ms)}`;
}

export function storlekText(b) {
  if (b < 1000) return `${b} B`;
  const [n, e] = b < 1e6 ? [b / 1e3, 'kB'] : b < 1e9 ? [b / 1e6, 'MB'] : [b / 1e9, 'GB'];
  return `${n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n)} ${e}`;
}

// ---- Markdown ----
// Gives a tree of [tag, attributes, children] and strings; the page makes elements and text nodes of it. No HTML string is ever
// made, so what the text holds stays text.

export const sakerLank = (u) => {
  const s = String(u).trim();
  if (!/^(https?:\/\/|mailto:)/i.test(s)) return null;
  try { return new URL(s).href; } catch { return null; }
};

// Each special character may look this far ahead for its other half, and all together this much; then the rest is plain text.
const FRAM = 2000, ORK = 2e7;
let ork = ORK;

function rad(s, djup = 0) {
  const ut = [];
  let t = '';
  const text = () => { if (t) ut.push(t); t = ''; };
  const inuti = (x) => (djup > 5 ? [x] : rad(x, djup + 1));
  for (let i = 0; i < s.length;) {
    const c = s[i];
    let m;
    if (c === '\\' && /[\\`*_{}[\]()#+\-.!~|>]/.test(s[i + 1] || '')) { t += s[i + 1]; i += 2; continue; }
    if (!'`*_~![<h\n'.includes(c)) { t += c; i++; continue; }
    const rest = ork > 0 ? s.slice(i, i + FRAM) : c;
    ork -= rest.length;
    if (c === '\n') { text(); ut.push(['br', {}, []]); i++; continue; }
    if (c === '`') {
      let n = 1;
      while (s[i + n] === '`') n++;
      const slut = n < 10 ? new RegExp(`[^\`]\`{${n}}(?!\`)`).exec(rest.slice(n)) : null;
      if (slut) { text(); ut.push(['code', {}, [rest.slice(n, n + slut.index + 1).replace(/^ ([^]*) $/, '$1')]]); i += n + slut.index + 1 + n; } else { t += '`'.repeat(n); i += n; }
      continue;
    }
    if ((c === '*' || c === '_') && !(c === '_' && /[\p{L}\p{N}]/u.test(s[i - 1] || ''))) {
      m = c === '*' ? /^\*\*(?=\S)([^]*?\S)\*\*/.exec(rest) : /^__(?=\S)([^]*?\S)__(?![\p{L}\p{N}])/u.exec(rest);
      if (m) { text(); ut.push(['strong', {}, inuti(m[1])]); i += m[0].length; continue; }
      m = c === '*' ? /^\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/.exec(rest) || /^\*([^\s*])\*(?!\*)/.exec(rest) : /^_(?=[^\s_])([^_]*[^\s_]|[^\s_])_(?![\p{L}\p{N}])/u.exec(rest);
      if (m) { text(); ut.push(['em', {}, inuti(m[1])]); i += m[0].length; continue; }
    }
    if (c === '~' && (m = /^~~(?=\S)([^]*?\S)~~/.exec(rest))) { text(); ut.push(['del', {}, inuti(m[1])]); i += m[0].length; continue; }
    if (c === '!' && (m = /^!\[([^\]]*)\]\(([^()\s]*)(?:\s[^)]*)?\)/.exec(rest))) { text(); ut.push(['span', { class: 'md-bild' }, [`Bild: ${m[1] || m[2]}`]]); i += m[0].length; continue; }
    if (c === '[' && (m = /^\[((?:[^[\]]|\[[^\]]*\])+)\]\(\s*<?((?:[^()\s<>]|\([^()\s]*\))*)>?(?:\s+["'][^)]*)?\)/.exec(rest))) {
      text();
      const href = sakerLank(m[2]);
      if (href) ut.push(['a', { href }, inuti(m[1])]);
      else ut.push(...inuti(m[1]), ` (${m[2]})`);
      i += m[0].length; continue;
    }
    if ((c === '<' && (m = /^<(https?:\/\/[^\s<>]+)>/.exec(rest))) || (c === 'h' && !/[\p{L}\p{N}]/u.test(s[i - 1] || '') && (m = /^(https?:\/\/[^\s<>"'`]*[^\s<>"'`.,;:!?)*_\]])/.exec(rest)))) {
      const href = sakerLank(m[1]);
      if (href) { text(); ut.push(['a', { href }, [m[1]]]); i += m[0].length; continue; }
    }
    t += c; i++;
  }
  text();
  return ut;
}

const RE = {
  staket: /^( {0,3})(`{3,}(?!`)|~{3,}(?!~))[^`]*$/, rubrik: /^ {0,3}(#{1,6})\s+(\S.*)$/, linje: /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/,
  citat: /^ {0,3}> ?/, punkt: /^(\s*)([-*+]|\d{1,9}[.)])(\s+)(.*)$/, tabell: { test: (r) => /^\|?\s*:?-+:?(\s*\|\s*:?-+:?)*\s*\|?$/.test(r.trim()) },
};
const celler = (r) => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

export function mdTrad(kalla, djup = 0) {
  const rader = Array.isArray(kalla) ? kalla : String(kalla).replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  if (djup === 0) ork = ORK;
  if (djup > 8) return [['p', {}, [rader.join('\n')]]];
  const ut = [], icke = [rader.length]; // icke[i]: where the next line that is not empty is, from i on
  for (let k = rader.length - 1; k >= 0; k--) icke[k] = rader[k].trim() ? k : k === rader.length - 1 ? rader.length : icke[k + 1];
  let i = djup === 0 && rader[0] === '---' && rader.indexOf('---', 1) > 0 ? rader.indexOf('---', 1) + 1 : 0;
  if (i) ut.push(['pre', {}, [['code', {}, [rader.slice(1, i - 1).join('\n')]]]]);
  const nyttBlock = (r, nasta) => !r.trim() || RE.staket.test(r) || RE.rubrik.test(r) || RE.linje.test(r) || RE.citat.test(r) || RE.punkt.test(r) || (r.includes('|') && RE.tabell.test(nasta || '') && nasta.includes('-') && nasta.includes('|'));
  while (i < rader.length) {
    const r = rader[i];
    let m;
    if (!r.trim()) { i++; continue; }
    if ((m = RE.staket.exec(r))) {
      const [, , staket] = m, indrag = m[1], kod = [];
      const slut = (x) => { const y = x.trim(); return y.length >= staket.length && y === staket[0].repeat(y.length) && /^ {0,3}\S/.test(x); };
      for (i++; i < rader.length && !slut(rader[i]); i++) kod.push(rader[i].startsWith(indrag) ? rader[i].slice(indrag.length) : rader[i]);
      i++;
      ut.push(['pre', {}, [['code', {}, [kod.join('\n')]]]]);
    } else if ((m = RE.rubrik.exec(r))) { ut.push([`h${m[1].length}`, {}, rad(m[2].trimEnd().replace(/(^|\s)#+$/, '').trimEnd())]); i++;
    } else if (RE.linje.test(r)) { ut.push(['hr', {}, []]); i++;
    } else if (RE.citat.test(r)) {
      const inne = [];
      while (i < rader.length && rader[i].trim() && (RE.citat.test(rader[i]) || !nyttBlock(rader[i], rader[i + 1]))) inne.push(rader[i++].replace(RE.citat, ''));
      ut.push(['blockquote', {}, mdTrad(inne, djup + 1)]);
    } else if (r.includes('|') && (rader[i + 1] || '').includes('|') && RE.tabell.test(rader[i + 1])) {
      const lage = celler(rader[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : null));
      const cell = (tag) => (c, k) => [tag, lage[k] ? { class: `md-${lage[k]}` } : {}, rad(c)];
      const huvud = ['thead', {}, [['tr', {}, celler(r).map(cell('th'))]]], kropp = [];
      for (i += 2; i < rader.length && rader[i].trim() && rader[i].includes('|'); i++) kropp.push(['tr', {}, celler(rader[i]).map(cell('td'))]);
      ut.push(['div', { class: 'md-tabell' }, [['table', {}, [huvud, ['tbody', {}, kropp]]]]]);
    } else if ((m = RE.punkt.exec(r))) {
      const bas = m[1].length, ordnad = /\d/.test(m[2]), poster = [];
      let luft = false;
      while (i < rader.length && (m = RE.punkt.exec(rader[i])) && m[1].length <= bas + 1 && /\d/.test(m[2]) === ordnad && !RE.linje.test(rader[i])) {
        const in_ = m[1].length + m[2].length + Math.min(m[3].length, 4), inne = [m[4]];
        for (i++; i < rader.length; i++) {
          const x = rader[i], ind = x.length - x.trimStart().length;
          if (!x.trim()) {
            const n = rader[icke[i]];
            if (n === undefined || n.length - n.trimStart().length < in_) break;
            inne.push(''); luft = true;
          } else if (ind >= in_) inne.push(x.slice(in_));
          else if (RE.punkt.test(x) ? ind > bas + 1 : !nyttBlock(x, rader[i + 1]) && inne.at(-1).trim()) inne.push(x.trimStart());
          else break;
        }
        const ruta = /^\[([ xX])\]\s+/.exec(inne[0]);
        if (ruta) inne[0] = inne[0].slice(ruta[0].length);
        let barn = mdTrad(inne, djup + 1);
        if (barn[0]?.[0] === 'p') barn = [...barn[0][2], ...barn.slice(1)];
        if (ruta) barn.unshift(['span', { class: ruta[1] === ' ' ? 'md-ruta' : 'md-ruta md-gjord' }, [ruta[1] === ' ' ? '☐ ' : '☑ ']]);
        poster.push(['li', ruta ? { class: 'md-uppgift' } : {}, barn]);
        const n = i < rader.length ? icke[i] : i, q = n > i && n < rader.length && RE.punkt.exec(rader[n]);
        if (q && q[1].length <= bas + 1 && /\d/.test(q[2]) === ordnad) { i = n; luft = true; }
      }
      const start = ordnad ? Number(/\d+/.exec(r)[0]) : 1;
      ut.push([ordnad ? 'ol' : 'ul', { ...(luft ? { class: 'md-luftig' } : {}), ...(start !== 1 ? { start: String(start) } : {}) }, poster]);
    } else {
      const p = [];
      do p.push(rader[i++]); while (i < rader.length && !nyttBlock(rader[i], rader[i + 1]));
      // Two spaces or a backslash at the end is a line break, else the lines flow together.
      ut.push(['p', {}, rad(p.map((x, k) => (k === p.length - 1 ? x.trim() : x.endsWith('  ') || x.endsWith('\\') ? `${x.replace(/\\$/, '').trim()}\n` : `${x.trim()} `)).join(''))]);
    }
  }
  return ut;
}

// ---- Zoom ----
/** Zooms so that the point (px, py) of the view stays under the pointer. */
export function zooma({ skala, x, y }, ny, px, py) {
  const s = Math.min(32, Math.max(0.02, ny)), k = s / skala;
  return { skala: s, x: px - (px - x) * k, y: py - (py - y) * k };
}
/** The whole picture in the view, never larger than its real size (a drawing without fixed size may grow). */
export function passa(vb, vh, b, h, vaxa = false) {
  const s = Math.min(vb / b, vh / h, vaxa ? Infinity : 1);
  return { skala: s, x: (vb - b * s) / 2, y: (vh - h * s) / 2 };
}
