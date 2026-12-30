// The page: the list, what is shown, versions, and contact with the server. See docs/teknik.md for the API.
import { el, ikon, ikonknapp, knapp } from './dom.js';
import { TYPNAMN, gruppera, klocka, kortTid, storlekText, typAv, vem, versionsTid } from './ren.js';
import { jamforelse, visare } from './visare.js';

const $ = (id) => document.getElementById(id);
const minne = { las: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, spara: (k, v) => { try { localStorage.setItem(k, v); } catch { /* full or off: only lost at the next start */ } } };
const ANGRA_MS = 6000, SEDD_MS = 1500;

let poster = [], vald = null;
let nr = null; // the version the user looks at; null = always the newest
let jamfor = null; // { a, b } version numbers; b null = always the newest
let foljMed = minne.las('folj', 'ja') === 'ja', infalld = minne.las('lista', 'ute') === 'inne';
let vy = null, vyNyckel = '';
// The version pickers of a comparison: they lie over each half and are filled in anew without the halves being rebuilt.
const vansterVal = el('span'), hogerVal = el('span');
const borttagna = new Map(); // id -> timer, removed here but not yet on the server

const post = (id = vald) => poster.find((p) => p.id === id);
const versionen = (p, n = nr) => p.versioner.find((v) => v.nr === n) || p.versioner.at(-1);
const synliga = () => gruppera(poster).flatMap((s) => s.poster).filter((p) => !borttagna.has(p.id));

const skicka = (vag, data) => fetch(vag, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PreV': '1' }, body: JSON.stringify(data) });

// ---- The list ----
function ritaLista() {
  const fokus = document.activeElement?.closest?.('[data-id]')?.dataset.id, rulle = $('rader').scrollTop, nu = Date.now();
  const rad = (p) => {
    if (borttagna.has(p.id)) return el('li', { 'data-id': p.id, class: 'borttagen' }, el('span', {}, 'Borttagen ur listan'), knapp('Ångra', () => angra(p.id)));
    return el('li', { 'data-id': p.id, class: p.olast ? 'olast' : null },
      el('button', { type: 'button', class: 'val', 'aria-current': p.id === vald ? 'true' : null, title: `${p.titel}\n${TYPNAMN[p.typ]}${p.kalla ? ` · ${p.kalla}` : ''}`, onclick: () => valj(p.id) },
        ikon(p.typ), el('span', { class: 'namn' }, el('span', { class: 'titel' }, p.titel), el('span', { class: 'vem' }, vem(p), p.fraga && !p.fraga.svar && el('span', { class: 'vantar' }, `${vem(p) ? ' · ' : ''}väntar på ditt val`))), p.olast && el('span', { class: 'osynlig' }, 'Ny.'),
        el('span', { class: 'osynlig' }, TYPNAMN[p.typ]), el('time', { 'data-tid': p.andrad }, kortTid(p.andrad, nu))),
      ikonknapp('bort', `Ta bort ${p.titel} ur listan`, () => taBort(p.id), { class: 'ikonknapp bort' }));
  };
  $('rader').replaceChildren(...gruppera(poster).map((s) => el('section', {}, el('h2', {}, s.namn), el('ul', {}, s.poster.map(rad)))));
  $('rader').scrollTop = rulle;
  if (fokus) $('rader').querySelector(`[data-id="${CSS.escape(fokus)}"] button`)?.focus({ preventScroll: true });
  const olasta = poster.filter((p) => p.olast && !borttagna.has(p.id) && p.id !== vald).length;
  const fall = $('fall'), text = infalld ? `Visa listan${olasta ? ` (${olasta} nya)` : ''}` : 'Dölj listan';
  fall.replaceChildren(ikon('lista'), ...(infalld && olasta ? [el('span', { class: 'antal' }, String(Math.min(olasta, 99)))] : []));
  fall.title = text;
  fall.setAttribute('aria-label', text);
  fall.setAttribute('aria-expanded', String(!infalld));
  document.body.classList.toggle('infalld', infalld);
  $('folj').setAttribute('aria-checked', String(foljMed));
}

function taBort(id) {
  const lista = synliga(), plats = lista.findIndex((p) => p.id === id);
  borttagna.set(id, setTimeout(async () => {
    try { const r = await skicka('/api/ta-bort', { id }); if (r.ok || r.status === 404) poster = poster.filter((p) => p.id !== id); } catch { /* no contact: it comes back in the list */ }
    borttagna.delete(id);
    rita();
  }, ANGRA_MS));
  if (id === vald) valj((lista[plats + 1] || lista[plats - 1])?.id ?? null); else ritaLista();
  $('rader').querySelector(`[data-id="${CSS.escape(id)}"] button`)?.focus({ preventScroll: true });
}
function angra(id) { clearTimeout(borttagna.get(id)); borttagna.delete(id); valj(id); }

// ---- What is shown ----
function valj(id) {
  if (id !== vald) { nr = null; jamfor = null; }
  vald = id;
  rita();
  $('rader').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

let seddTimer;
/** Seen when it has been in front of the user for a moment. */
function markeraSedd() {
  clearTimeout(seddTimer);
  const p = post();
  if (!p?.olast || document.hidden) return;
  seddTimer = setTimeout(() => { if (!document.hidden && vald === p.id && !borttagna.has(p.id)) skicka('/api/last', { id: p.id }).catch(() => {}); }, SEDD_MS);
}

function byttVy(nyckel, skapa) {
  vy?.stang();
  vyNyckel = nyckel;
  const scen = $('scen');
  scen.replaceChildren();
  scen.className = '';
  vy = null;
  vy = skapa(scen);
  $('verktyg').replaceChildren(...(vy?.verktyg || []));
}

// ---- A question from the chat: choose, say more if you like, send ----
const utkast = new Map(); // question id -> { val, kommentar, andra, skickar, fel }
let fragaNyckel = '';
const utkastFor = (p) => { const { id } = p.fraga; if (!utkast.has(id)) utkast.set(id, { val: null, kommentar: '' }); return utkast.get(id); };
const visaValdISidan = (p) => { for (const r of $('scen').querySelectorAll('iframe')) r.contentWindow?.postMessage({ prevVald: utkastFor(p).val ?? p.fraga.svar?.val ?? null }, new URL(p.versioner.at(-1).url).origin); };

function ritaFraga(p) {
  const ruta = $('fraga'), f = p?.fraga;
  ruta.hidden = !f;
  if (!f) { fragaNyckel = ''; return ruta.replaceChildren(); }
  const u = utkastFor(p), svarat = f.svar && !u.andra;
  const nyckel = JSON.stringify([p.id, f, svarat]);
  if (nyckel !== fragaNyckel) { // built anew only when the question is another: what is being typed stays
    fragaNyckel = nyckel;
    if (svarat) {
      ruta.replaceChildren(el('p', { class: 'fragetext' }, f.text),
        el('div', { class: 'svarat' }, el('span', {}, 'Du valde ', el('b', {}, f.svar.val), f.svar.kommentar ? ` – ${f.svar.kommentar}` : '', el('span', { class: 'tyst' }, ` · skickat till ${vem(p) || 'chatten'} ${klocka(f.svar.tid)}`)),
          knapp('Ändra', () => { Object.assign(u, { andra: true, val: f.svar.val, kommentar: f.svar.kommentar || '' }); rita(); })));
    } else {
      const falt = el('input', { type: 'text', maxlength: 2000, placeholder: 'Kommentar, om du vill', 'aria-label': 'Kommentar till valet', autocomplete: 'off' });
      falt.value = u.kommentar;
      falt.oninput = () => { u.kommentar = falt.value; };
      ruta.replaceChildren(el('p', { class: 'fragetext' }, f.text),
        el('div', { class: 'alternativ', role: 'group', 'aria-label': f.text }, f.val.map((v) => el('button', { type: 'button', 'data-alt': v, onclick: () => valjSvar(p.id, v) }, v))),
        el('div', { class: 'skicka' }, falt, el('button', { type: 'submit', class: 'huvud' }, 'Skicka')),
        el('p', { class: 'fragefel', role: 'alert' }));
    }
  }
  if (!svarat) {
    for (const b of ruta.querySelectorAll('[data-alt]')) { b.setAttribute('aria-pressed', String(b.dataset.alt === u.val)); b.disabled = !!u.skickar; }
    const s = ruta.querySelector('.huvud');
    s.disabled = !u.val || !!u.skickar;
    s.textContent = u.skickar ? 'Skickar …' : 'Skicka';
    if (ruta.querySelector('.fragefel').textContent !== (u.fel || '')) ruta.querySelector('.fragefel').textContent = u.fel || '';
  }
  visaValdISidan(p);
}
function valjSvar(id, val) {
  const p = post(id);
  if (!p?.fraga?.val.includes(val)) return;
  const u = utkastFor(p);
  if (u.skickar) return;
  Object.assign(u, { val, fel: null, andra: !!p.fraga.svar });
  rita();
}
async function skickaSvar() {
  const p = post(), u = p?.fraga && utkastFor(p);
  if (!u?.val || u.skickar) return;
  Object.assign(u, { skickar: true, fel: null });
  rita();
  try {
    const r = await skicka('/api/svara', { id: p.id, fraga: p.fraga.id, val: u.val, kommentar: u.kommentar });
    const d = await r.json();
    if (!r.ok) throw new Error(d.fel);
    poster = poster.map((q) => (q.id === p.id ? d.post : q));
    utkast.delete(p.fraga.id);
  } catch (e) { Object.assign(u, { skickar: false, fel: e instanceof TypeError ? 'Ingen kontakt med PreV just nu. Försök igen.' : e.message }); }
  rita();
}
$('fraga').onsubmit = (e) => { e.preventDefault(); skickaSvar(); };
// From the page that is shown (val-i-sidan.js). It can only point at one of the options; nothing is sent until the user does it here.
window.addEventListener('message', (e) => {
  const p = post(), ram = [...$('scen').querySelectorAll('iframe')].find((r) => r.contentWindow === e.source);
  if (!p?.fraga || !e.data || !ram || e.origin !== new URL(p.versioner.at(-1).url).origin) return;
  if (e.data.prevRedo) visaValdISidan(p); // A real click in the page moves the focus there. So the page cannot change the choice by itself while the user writes or is about to send.
  else if (typeof e.data.prevVal === 'string' && document.activeElement === ram && navigator.userActivation?.isActive !== false) valjSvar(p.id, e.data.prevVal);
});

let atergeFokus = null; // set when a version control was in use, called when everything is in the page again
function ritaVersioner(p) {
  const ruta = $('versioner'), vv = p?.versioner || [];
  const iBruk = [ruta, vansterVal, hogerVal], fokus = iBruk.some((r) => r.contains(document.activeElement)) ? document.activeElement.dataset.k : null;
  if (vv.length < 2) return ruta.replaceChildren();
  const nu = Date.now(), namn = (v) => `${vv.indexOf(v) + 1} av ${vv.length} · ${versionsTid(v.tid, nu)}`;
  const val = (k, titel, valt, vid) => {
    const s = el('select', { 'data-k': k, title: titel, 'aria-label': titel, onchange: () => vid(Number(s.value)) }, [...vv].reverse().map((v) => el('option', { value: v.nr }, namn(v))));
    s.value = valt.nr;
    return s;
  };
  if (jamfor) {
    const a = versionen(p, jamfor.a), b = versionen(p, jamfor.b);
    vansterVal.replaceChildren(val('a', 'Version till vänster', a, (n) => { jamfor.a = n; rita(); }));
    hogerVal.replaceChildren(val('b', 'Version till höger', b, (n) => { jamfor.b = n === vv.at(-1).nr ? null : n; rita(); }));
    ruta.replaceChildren(knapp('Sluta jämföra', slutaJamfora, { 'data-k': 'jamfor', class: 'tryckt', title: 'Sluta jämföra (Esc)' }));
  } else {
    const v = versionen(p), i = vv.indexOf(v);
    ruta.replaceChildren(
      ikonknapp('bak', 'Äldre version (←)', () => stega(-1), { disabled: i === 0, 'data-k': 'bak' }),
      val('v', 'Version', v, (n) => { nr = n === vv.at(-1).nr ? null : n; rita(); }),
      ikonknapp('fram', 'Nyare version (→)', () => stega(1), { disabled: i === vv.length - 1, 'data-k': 'fram' }),
      knapp('Jämför', () => { jamfor = i ? { a: vv[i - 1].nr, b: nr } : { a: v.nr, b: vv[1].nr }; rita(); }, { 'data-k': 'jamfor' }));
  }
  if (fokus) atergeFokus = () => (iBruk.map((r) => r.querySelector(`[data-k="${fokus}"]:not(:disabled)`)).find(Boolean) || ruta.querySelector('button:not(:disabled)'))?.focus();
}
function stega(d) {
  const p = post();
  if (!p || jamfor) return;
  const v = p.versioner[p.versioner.indexOf(versionen(p)) + d];
  if (v) { nr = v === p.versioner.at(-1) ? null : v.nr; rita(); }
}
function slutaJamfora() { jamfor = null; rita(); }

function rita() {
  if (vald && (!post() || borttagna.has(vald))) { vald = synliga()[0]?.id ?? null; nr = null; jamfor = null; }
  const p = post();
  // The oldest versions fall away in time: then the oldest one left takes their place.
  const finns = (n) => n === null || p.versioner.some((v) => v.nr === n);
  if (p && !finns(nr)) nr = p.versioner[0].nr;
  if (p && jamfor && !(finns(jamfor.a) && finns(jamfor.b))) {
    if (!finns(jamfor.a)) jamfor.a = p.versioner[0].nr;
    if (!finns(jamfor.b)) jamfor.b = null;
    if (versionen(p, jamfor.a) === versionen(p, jamfor.b)) jamfor = null;
  }
  if (jamfor && p.versioner.length < 2) jamfor = null;
  ritaLista();
  ritaVersioner(p);
  ritaFraga(p);
  document.title = p ? `PreV – ${p.titel}` : 'PreV';
  $('rubrik').querySelector('h1').textContent = p ? p.titel : 'PreV';
  if (!p) {
    $('rubrik').querySelector('p').textContent = '';
    if (vyNyckel !== 'tom') byttVy('tom', (s) => { s.append(el('div', { class: 'tom' }, ikon('bild'), el('p', {}, 'Här visas bilder, sidor och annat som chattarna i herdr gör, så snart de har något att visa.'))); return { stang() {} }; });
    return;
  }
  const v = versionen(p), typ = typAv(p, v), fran = [p.space, vem(p)].filter(Boolean).join(' / ');
  $('rubrik').querySelector('p').textContent = [fran, TYPNAMN[typ], p.adress || (v.storlek ? storlekText(v.storlek) : null)].filter(Boolean).join(' · ');
  $('rubrik').title = p.kalla || p.adress || '';
  if (jamfor) {
    const del = (n) => { const x = versionen(p, n); return { v: x, typ: typAv(p, x) }; };
    const a = { ...del(jamfor.a), namn: vansterVal }, b = { ...del(jamfor.b), namn: hogerVal }, nyckel = `jamfor|${p.id}|${a.v.nr}|${b.v.nr}`;
    if (nyckel !== vyNyckel) byttVy(nyckel, (s) => jamforelse(s, a, b));
  } else {
    const nyckel = `${p.id}|${typ}`;
    if (nyckel === vyNyckel) vy.byt(v); else byttVy(nyckel, (s) => { s.className = `vy-${typ}`; return visare[typ](s, v); });
  }
  atergeFokus?.();
  atergeFokus = null;
  markeraSedd();
}

// ---- Contact with the server ----
let hamtar = null, igen = false;
/** Fetches the list; calls that come meanwhile share one more fetch after it. */
function hamta() {
  if (hamtar) { igen = true; return hamtar; }
  hamtar = (async () => {
    do {
      igen = false;
      const r = await fetch('/api/lista');
      if (!r.ok) throw new Error(String(r.status));
      poster = (await r.json()).poster;
    } while (igen);
    if (!vald) vald = synliga()[0]?.id ?? null;
    rita();
  })().finally(() => { hamtar = null; });
  return hamtar;
}

let borta;
function kontakt(finns) {
  if (finns) { clearTimeout(borta); borta = null; $('kontakt').textContent = ''; }
  else borta ??= setTimeout(() => { $('kontakt').textContent = 'Ingen kontakt med PreV just nu. Den kommer tillbaka när en chatt visar något.'; }, 2500);
}
let version;
/** A newer PreV has taken over: load its page. */
async function kollaVersion() {
  const s = await (await fetch('/api/status')).json();
  if (version && version !== s.version) location.reload();
  version = s.version;
}
function lyssna() {
  const h = new EventSource('/api/handelser');
  h.onopen = () => { kontakt(true); kollaVersion().catch(() => {}); hamta().catch(() => {}); };
  h.onerror = () => { kontakt(false); if (h.readyState === EventSource.CLOSED) setTimeout(lyssna, 2000); };
  h.addEventListener('andrat', () => hamta().catch(() => {}));
  h.addEventListener('visa', async (e) => {
    const { id } = JSON.parse(e.data);
    if (borttagna.has(id)) { clearTimeout(borttagna.get(id)); borttagna.delete(id); } // before the list: the timer may run out meanwhile
    try { await hamta(); } catch { return; }
    if (!post(id)) return;
    if (!foljMed && id !== vald) return ritaLista();
    const samma = id === vald;
    if (samma && !jamfor) nr = null;
    valj(id);
    if (samma && post(id).typ === 'adress') vy.ladda?.(); // the same address again: what lies behind it has changed
  });
}

// ---- Buttons and keys ----
$('fall').onclick = () => { infalld = !infalld; minne.spara('lista', infalld ? 'inne' : 'ute'); ritaLista(); };
$('folj').onclick = () => { foljMed = !foljMed; minne.spara('folj', foljMed ? 'ja' : 'nej'); ritaLista(); };
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.key === 'Escape' && jamfor) return slutaJamfora();
  if (e.target.matches?.('input, select, textarea, video, audio')) return;
  const steg = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (steg) {
    if (e.target.closest?.('.textrulle')) return; // there the arrows scroll
    const lista = synliga(), i = lista.findIndex((p) => p.id === vald), till = lista[i + steg];
    e.preventDefault();
    if (!till) return;
    const ilistan = $('rader').contains(document.activeElement);
    valj(till.id);
    if (ilistan) $('rader').querySelector('[aria-current]')?.focus();
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (!jamfor) { e.preventDefault(); stega(e.key === 'ArrowLeft' ? -1 : 1); }
  } else if (vy?.tangent?.(e)) e.preventDefault();
});
document.addEventListener('visibilitychange', markeraSedd);
setInterval(() => { for (const t of document.querySelectorAll('time[data-tid]')) t.textContent = kortTid(Number(t.dataset.tid)); }, 20e3);

ritaLista();
hamta().catch(() => rita());
lyssna();
