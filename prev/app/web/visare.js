// One viewer per kind. visare[typ](host, version, { jamfor }) gives { verktyg, byt(version), stang(), tangent?(event), ladda?() }.
// byt() shows another version in place and keeps zoom, scroll, place and camera.
import { el, ikon, ikonknapp, segment } from './dom.js';
import { andelse, mdTrad, passa, zooma } from './ren.js';

const fel = (host, text) => { host.querySelector(':scope > .fel')?.remove(); if (text) host.append(el('p', { class: 'fel', role: 'alert' }, text)); };

// ---- Pictures ----
/** One or two pictures with the same zoom and place. ytor: [host] or [host, host]; with skjut both lie in one host under a slider. */
export function bildyta(vyer, { skjut = false } = {}) {
  let lage = 'passa', s = { skala: 1, x: 0, y: 0 }, stangd = false;
  const procent = el('output', { class: 'procent', 'aria-label': 'Förstoring' });
  const lagen = segment('Storlek', [['passa', 'Passa'], ['hundra', '100 %']], 'passa', (v) => (v === 'passa' ? tillPassa() : tillHundra()));
  const delar = vyer.map(({ host, url }) => {
    const bild = el('img', { alt: '', draggable: 'false' });
    host.classList.add('bildyta');
    host.append(bild);
    return { host, bild, url, b: 0, h: 0, vaxa: false };
  });
  const forst = delar[0].host;
  const matt = () => [Math.max(...delar.map((d) => d.b)), Math.max(...delar.map((d) => d.h))];

  function rita() {
    for (const d of delar) {
      if (!d.b) continue;
      d.bild.style.width = `${d.b * s.skala}px`;
      d.bild.style.height = `${d.h * s.skala}px`;
      d.bild.style.transform = `translate(${s.x}px, ${s.y}px)`;
      d.bild.classList.toggle('pixlar', s.skala >= 4 && !d.vaxa);
    }
    procent.textContent = `${Math.round(s.skala * 100)} %`;
    lagen.satt(lage === 'passa' ? 'passa' : Math.abs(s.skala - 1) < 0.001 ? 'hundra' : '');
    if (skjut) skar();
  }
  function tillPassa() {
    lage = 'passa';
    const [b, h] = matt();
    if (b) s = passa(forst.clientWidth, forst.clientHeight, b, h, delar.every((d) => d.vaxa));
    rita();
  }
  const zoomaTill = (skala, x = forst.clientWidth / 2, y = forst.clientHeight / 2) => { lage = 'fri'; s = zooma(s, skala, x, y); rita(); };
  const tillHundra = (x, y) => zoomaTill(1, x, y);

  function ladda(d, url) {
    d.url = url;
    const ny = new Image();
    ny.onload = () => {
      if (stangd || d.url !== url) return;
      fel(d.host, null);
      d.bild.src = url;
      [d.b, d.h, d.vaxa] = [ny.naturalWidth || 300, ny.naturalHeight || 150, andelse(new URL(url).pathname) === 'svg'];
      if (lage === 'passa') tillPassa(); else rita();
    };
    ny.onerror = () => { if (!stangd && d.url === url) fel(d.host, 'Bilden gick inte att läsa in.'); };
    ny.src = url;
  }

  // The slider: the newer picture lies on top and is cut at the handle.
  let andel = 50;
  const rege = skjut && el('input', { type: 'range', min: 0, max: 100, step: 0.1, value: 50, class: 'skjut', 'aria-label': 'Flytta gränsen mellan versionerna', oninput: () => { andel = Number(rege.value); skar(); } });
  const linje = skjut && el('div', { class: 'skjutlinje', 'aria-hidden': 'true' }, el('span', {}, ikon('bak'), ikon('fram')));
  function skar() {
    const x = forst.clientWidth * andel / 100;
    linje.style.transform = `translateX(${x}px)`;
    delar[1].bild.style.clipPath = `inset(0 0 0 ${Math.max(0, x - s.x)}px)`;
    delar[0].bild.style.clipPath = `inset(0 ${Math.max(0, delar[0].b * s.skala + s.x - x)}px 0 0)`;
  }
  if (skjut) forst.append(linje, rege);

  const slapp = [];
  const pa = (e, typ, f, o) => { e.addEventListener(typ, f, o); slapp.push(() => e.removeEventListener(typ, f, o)); };
  for (const host of new Set(delar.map((d) => d.host))) {
    let drag = null;
    pa(host, 'wheel', (e) => {
      e.preventDefault();
      const r = host.getBoundingClientRect();
      const steg = e.deltaY * (e.deltaMode === 1 ? 30 : 1);
      zoomaTill(s.skala * Math.exp(-Math.max(-240, Math.min(240, steg)) * 0.0018), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    pa(host, 'pointerdown', (e) => {
      if (e.button || e.target === rege) return;
      if (skjut && e.target.closest('.skjutlinje')) drag = { skjut: true };
      else drag = { x: e.clientX - s.x, y: e.clientY - s.y };
      host.setPointerCapture(e.pointerId);
      host.classList.add('drar');
    });
    pa(host, 'pointermove', (e) => {
      if (!drag) return;
      if (drag.skjut) { andel = Math.max(0, Math.min(100, (e.clientX - host.getBoundingClientRect().left) / host.clientWidth * 100)); rege.value = andel; return skar(); }
      if (lage === 'passa' && Math.hypot(e.clientX - drag.x - s.x, e.clientY - drag.y - s.y) < 4) return;
      lage = 'fri';
      s = { ...s, x: e.clientX - drag.x, y: e.clientY - drag.y };
      rita();
    });
    for (const t of ['pointerup', 'pointercancel']) pa(host, t, () => { drag = null; host.classList.remove('drar'); });
    pa(host, 'dblclick', (e) => {
      if (e.target.closest?.('.skjutlinje')) return;
      const r = host.getBoundingClientRect();
      if (lage === 'passa') tillHundra(e.clientX - r.left, e.clientY - r.top); else tillPassa();
    });
  }
  const vakt = new ResizeObserver(() => (lage === 'passa' ? tillPassa() : rita()));
  vakt.observe(forst);
  for (const d of delar) ladda(d, d.url);
  return {
    verktyg: [ikonknapp('minus', 'Förminska (−)', () => zoomaTill(s.skala / 1.25)), procent, ikonknapp('plus', 'Förstora (+)', () => zoomaTill(s.skala * 1.25)), lagen],
    bytUrl: (nr, url) => { if (delar[nr].url !== url) ladda(delar[nr], url); },
    tangent(e) {
      if (e.key === '+' || e.key === '=') zoomaTill(s.skala * 1.25);
      else if (e.key === '-') zoomaTill(s.skala / 1.25);
      else if (e.key === '0') tillPassa();
      else if (e.key === '1') tillHundra();
      else return false;
      return true;
    },
    stang() { stangd = true; vakt.disconnect(); slapp.forEach((f) => f()); },
  };
}

const bild = (host, v) => {
  const y = bildyta([{ host, url: v.url }]);
  return { ...y, byt: (n) => y.bytUrl(0, n.url) };
};

// ---- Pages and addresses ----
const SANDLADA = 'allow-scripts allow-forms allow-popups allow-modals allow-downloads allow-same-origin';
const BREDD = { mobil: 390, platta: 820 };
let breddVal = 'full';

function sida(host, v, { jamfor } = {}) {
  let ram, url = v.url, bredd = breddVal;
  const yta = el('div', { class: 'sidyta' });
  host.append(yta);
  // Beside each other a page keeps the width of a screen and is made smaller, instead of falling over to its mobile look.
  function matta() {
    const b = BREDD[bredd] || (jamfor ? Math.max(1200, host.clientWidth) : 0), h = host.clientHeight;
    host.classList.toggle('smal', !!BREDD[bredd]);
    const skala = b ? Math.min(1, host.clientWidth / b) : 1;
    yta.style.width = b ? `${b}px` : '100%';
    yta.style.height = `${h / skala}px`;
    yta.style.transform = skala < 1 ? `scale(${skala})` : '';
    yta.style.marginLeft = b ? `${Math.max(0, (host.clientWidth - b * skala) / 2)}px` : '';
  }
  // The new one is loaded behind the old, so that the page does not blink white when it changes.
  function ladda() {
    const forra = ram;
    ram = el('iframe', { sandbox: SANDLADA, allow: 'fullscreen; autoplay; clipboard-write', src: url, title: 'Sidan som visas', class: forra ? 'vantar' : null });
    const denna = ram, klar = () => { if (denna !== ram) return denna.remove(); denna.classList.remove('vantar'); for (const r of [...yta.children]) if (r !== denna) r.remove(); };
    if (forra) { denna.addEventListener('load', klar, { once: true }); setTimeout(klar, 4000); }
    yta.append(denna);
  }
  const vakt = new ResizeObserver(matta);
  vakt.observe(host);
  matta();
  ladda();
  const kopiera = ikonknapp('kopiera', 'Kopiera adressen', async () => {
    try { await navigator.clipboard.writeText(url); kopiera.classList.add('gjord'); kopiera.title = 'Kopierad'; setTimeout(() => { kopiera.classList.remove('gjord'); kopiera.title = 'Kopiera adressen'; }, 1500); } catch { kopiera.title = 'Gick inte att kopiera'; }
  });
  const breddknappar = segment('Bredd', [['mobil', 'Mobil'], ['platta', 'Platta'], ['full', 'Full']], bredd, (n) => { bredd = breddVal = n; matta(); });
  return {
    verktyg: [breddknappar, ikonknapp('ladda', 'Ladda om', ladda), kopiera, ikonknapp('ut', 'Öppna i ett eget fönster', () => window.open(url, '_blank', 'noopener'))],
    bredd: (n) => { bredd = n; matta(); },
    byt(n) { if (n.url !== url) { url = n.url; ladda(); } },
    ladda,
    stang: () => vakt.disconnect(),
  };
}

// ---- PDF ----
function pdf(host, v) {
  let url = v.url, ram;
  const ladda = () => { ram?.remove(); ram = el('iframe', { src: url, title: 'PDF', class: 'pdf' }); host.append(ram); };
  ladda();
  return {
    verktyg: [ikonknapp('ut', 'Öppna i ett eget fönster', () => window.open(url, '_blank', 'noopener'))],
    byt(n) { if (n.url !== url) { url = n.url; ladda(); } },
    stang() {},
  };
}

// ---- Film and sound ----
const spelare = (tag) => (host, v) => {
  let url = v.url;
  const s = el(tag, { controls: true, preload: 'metadata', src: url, class: 'spelare', playsinline: true });
  s.addEventListener('error', () => fel(host, tag === 'video' ? 'Filmen gick inte att spela upp.' : 'Ljudet gick inte att spela upp.'));
  host.append(s);
  return {
    verktyg: [],
    byt(n) {
      if (n.url === url) return;
      const { currentTime, paused } = s;
      url = n.url;
      fel(host, null);
      s.src = url;
      s.addEventListener('loadedmetadata', () => { s.currentTime = Math.min(currentTime, s.duration || 0); if (!paused) s.play().catch(() => {}); }, { once: true });
    },
    stang() { s.pause(); s.removeAttribute('src'); s.load(); },
  };
};

// ---- Text ----
const MAX = 1.5e6, MAX_MD = 4e5; // longer Markdown is shown as it is written
const bygg = (n) => {
  if (typeof n === 'string') return document.createTextNode(n);
  const e = el(n[0], n[1], n[2].map(bygg));
  if (n[0] === 'a') { e.target = '_blank'; e.rel = 'noopener noreferrer'; }
  return e;
};

function text(host, v) {
  const rulle = el('div', { class: 'textrulle', tabindex: 0, role: 'region', 'aria-label': 'Texten' });
  host.append(rulle);
  let url, innehall = '', md = false, kallvy = false, varv = 0;
  const vyval = segment('Visning', [['las', 'Läs'], ['kalla', 'Källtext']], 'las', (n) => { kallvy = n === 'kalla'; rita(); });
  function rita() {
    const { scrollTop } = rulle;
    rulle.replaceChildren(md && !kallvy ? el('article', { class: 'md' }, mdTrad(innehall).map(bygg)) : el('pre', { class: 'ratext' }, innehall));
    vyval.hidden = !md;
    rulle.scrollTop = scrollTop;
  }
  async function byt(n) {
    if (n.url === url) return;
    url = n.url;
    const mitt = ++varv;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      let t = await r.text();
      if (mitt !== varv) return;
      if (t.length > MAX) t = `${t.slice(0, MAX)}\n\n… Texten är längre än så här. Resten visas inte.`;
      fel(host, null);
      innehall = t;
      md = t.length <= MAX_MD && ['md', 'markdown'].includes(andelse(n.namn));
      rita();
    } catch { if (mitt === varv) { url = null; fel(host, 'Texten gick inte att läsa in.'); } }
  }
  vyval.hidden = true;
  byt(v);
  return { verktyg: [vyval], byt, rulle, stang() { varv++; } };
}

// ---- 3D ----
function modell3d(host, v) {
  let vy = null, stangd = false, senast = v;
  const matt = el('span', { class: 'tyst matt' });
  const rutnat = ikonknapp('rutnat', 'Rutnät', () => { const pa = rutnat.getAttribute('aria-pressed') !== 'true'; rutnat.setAttribute('aria-pressed', String(pa)); vy?.rutnat(pa); }, { 'aria-pressed': 'true' });
  const lyssna = (p) => p.then((m) => { if (!stangd && m) { fel(host, null); matt.textContent = m; } }, (e) => { if (!stangd) { console.error(e); matt.textContent = ''; fel(host, e.webgl ? 'Fönstret kan inte visa 3D just nu.' : 'Modellen gick inte att läsa in.'); } });
  lyssna(import('./modell.js').then((m) => {
    if (stangd) return null;
    vy = m.modellvy(host);
    vy.rutnat(rutnat.getAttribute('aria-pressed') === 'true');
    return vy.ladda(senast);
  }));
  return {
    verktyg: [matt, rutnat, ikonknapp('hem', 'Återställ vyn', () => vy?.hem())],
    byt(n) { if (n.url !== senast.url) { senast = n; if (vy) lyssna(vy.ladda(n)); } },
    stang() { stangd = true; vy?.stang(); },
  };
}

export const visare = { bild, sida, adress: sida, pdf, film: spelare('video'), ljud: spelare('audio'), text, modell3d };

// ---- Compare ----
let jamforSatt = 'bredvid';
/** Two versions beside each other, or two pictures under a slider. a and b: { v, typ, namn }, namn being the element over each half. */
export function jamforelse(host, a, b) {
  const bada = a.typ === 'bild' && b.typ === 'bild';
  let delar = [], ytor;
  const verktyg = el('div', { class: 'grupp' });
  const satt = bada && segment('Jämför', [['bredvid', 'Bredvid'], ['skjut', 'Skjutreglage']], jamforSatt, (v) => { jamforSatt = v; bygga(); });
  function bygga() {
    delar.forEach((d) => d.stang());
    const skjut = bada && jamforSatt === 'skjut';
    const ruta = (x, klass) => el('div', { class: `halva ${klass}` }, el('p', { class: 'versionsnamn' }, x.namn), el('div', { class: 'yta' }));
    ytor = skjut ? [el('div', { class: 'halva' }, el('div', { class: 'yta' }), el('p', { class: 'versionsnamn' }, a.namn), el('p', { class: 'versionsnamn hoger' }, b.namn))] : [ruta(a, 'a'), ruta(b, 'b')];
    host.replaceChildren(el('div', { class: `jamfor ${skjut ? 'skjuts' : ''}` }, ytor));
    const y = ytor.map((e) => e.querySelector('.yta'));
    if (bada) {
      delar = [bildyta([{ host: y[0], url: a.v.url }, { host: y[1] || y[0], url: b.v.url }], { skjut })];
      verktyg.replaceChildren(...delar[0].verktyg, satt);
      return;
    }
    delar = [visare[a.typ](y[0], a.v, { jamfor: true }), visare[b.typ](y[1], b.v, { jamfor: true })];
    verktyg.replaceChildren();
    if (delar.every((d) => d.bredd)) {
      delar.forEach((d) => d.bredd('full'));
      verktyg.append(segment('Bredd', [['mobil', 'Mobil'], ['platta', 'Platta'], ['full', 'Full']], 'full', (n) => delar.forEach((d) => d.bredd(n))));
    }
    if (delar.every((d) => d.rulle)) {
      const [r, t] = delar.map((d) => d.rulle);
      for (const [x, z] of [[r, t], [t, r]]) x.addEventListener('scroll', () => { if (Math.abs(z.scrollTop - x.scrollTop) > 1 && x.matches(':hover, :focus-within')) z.scrollTop = x.scrollTop; }, { passive: true });
    }
  }
  bygga();
  return { verktyg: [verktyg], tangent: (e) => delar[0].tangent?.(e), stang() { delar.forEach((d) => d.stang()); } };
}
