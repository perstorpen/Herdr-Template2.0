// Small helpers for making elements. Text always goes in as text nodes.
export function el(tag, egenskaper = {}, ...barn) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(egenskaper)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...barn.flat().filter((b) => b !== null && b !== undefined && b !== false));
  return e;
}

const BANOR = {
  bild: 'M2.5 3h11v10h-11zM2.5 11l3.2-3.4 2.6 2.7 1.9-1.8 3.3 3M10.6 6.1h.01', sida: 'M2 3h12v10H2zM2 6h12M4 4.5h.01M5.8 4.5h.01',
  pdf: 'M4 1.8h5.2L12.5 5v9.2H4zM9 2v3.2h3.3M6 8.2h4.4M6 10.8h4.4', film: 'M2 3.5h12v9H2zM6.8 6v4l3.3-2z', ljud: 'M3 6.3v3.4M5.5 4v8M8 2.3v11.4M10.5 4.6v6.8M13 6.5v3',
  modell3d: 'M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9zM2.8 5L8 8l5.2-3M8 8v6', text: 'M3 3.5h10M3 6.5h10M3 9.5h10M3 12.5h6', adress: 'M8 2a6 6 0 100 12A6 6 0 008 2zM2 8h12M8 2c-4 4-4 8 0 12M8 2c4 4 4 8 0 12',
  bort: 'M4 4l8 8M12 4l-8 8', lista: 'M2 3h12v10H2zM6 3v10', bak: 'M10 3L5 8l5 5', fram: 'M6 3l5 5-5 5', ladda: 'M13 8a5 5 0 11-1.6-3.7M13 2.2v3.2H9.8',
  ut: 'M9 2.5h4.5V7M13.5 2.5L7.5 8.5M11.5 9.5v4h-9v-9h4', kopiera: 'M5.5 5.5h8v8h-8zM3.5 10.5h-1v-8h8v1', minus: 'M3.5 8h9', plus: 'M3.5 8h9M8 3.5v9', hem: 'M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10', rutnat: 'M2.5 2.5h11v11h-11zM2.5 6.2h11M2.5 9.8h11M6.2 2.5v11M9.8 2.5v11',
};
export function ikon(namn) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('ikon');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', BANOR[namn] || BANOR.text);
  s.append(p);
  return s;
}

export const knapp = (text, vid, mer = {}) => el('button', { type: 'button', onclick: vid, ...mer }, text);
export const ikonknapp = (namn, titel, vid, mer = {}) => el('button', { type: 'button', class: 'ikonknapp', title: titel, 'aria-label': titel, onclick: vid, ...mer }, ikon(namn));

/** A row of choices where one is pressed: segment([['a','A']], 'a', (v) => …). The element gets .satt(v). */
export function segment(namn, val, valt, vid) {
  const e = el('div', { class: 'segment', role: 'group', 'aria-label': namn });
  e.satt = (v) => { for (const b of e.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
  for (const [v, t] of val) { const b = knapp(t, () => { e.satt(v); vid(v); }); b.dataset.v = v; e.append(b); }
  e.satt(valt);
  return e;
}
