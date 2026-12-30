import test from 'node:test';
import assert from 'node:assert/strict';
import { gruppera, vem, kortTid, versionsTid, storlekText, typAv, mdTrad, sakerLank, zooma, passa } from '../app/web/ren.js';

const post = (id, space, flik, andrad) => ({ id, space, flik, andrad });

test('one list per space, Codex among the chats, what changed last first', () => {
  const g = gruppera([post(1, 'Hemma', 'Questions', 10), post(2, 'Jobbet', 'Planering', 30), post(3, 'Hemma', 'Codex', 20), post(4, 'Hemma', 'Questions', 40), post(5, '', '', 5)]);
  assert.deepEqual(g.map((s) => [s.namn, s.poster.map((p) => p.id)]), [
    ['Hemma', [4, 3, 1]], ['Jobbet', [2]], ['Övrigt', [5]],
  ]);
  assert.deepEqual(gruppera([]), []);
});

test('who showed it: the tab, without the name of the space first', () => {
  const v = (space, flik) => vem({ space, flik });
  assert.equal(v('Hemma', 'Hemma Building'), 'Building'); assert.equal(v('Hemma', 'Codex'), 'Codex');
  assert.equal(v('Hemma', 'Hemma'), 'Hemma'); assert.equal(v('Hem', 'Hemma Building'), 'Hemma Building');
  assert.equal(v('', 'Codex'), 'Codex'); assert.equal(v(undefined, undefined), '');
});

test('times in the list and for versions', () => {
  const t = (...a) => new Date(...a).getTime(), nu = t(2026, 11, 30, 8, 14, 30);
  assert.equal(kortTid(nu - 5e3, nu), 'nu');
  assert.equal(kortTid(nu + 5e3, nu), 'nu');
  assert.equal(kortTid(nu - 4 * 60e3, nu), '4 min');
  assert.equal(kortTid(t(2026, 11, 30, 6, 5), nu), '06:05');
  assert.equal(kortTid(t(2026, 11, 29, 23, 59), nu), 'i går');
  assert.equal(kortTid(t(2026, 11, 28, 12), nu), '28 dec');
  assert.equal(kortTid(t(2025, 4, 1, 12), nu), '1 maj 2025');
  assert.equal(kortTid(t(2026, 11, 29, 23, 50), t(2026, 11, 30, 0, 5)), '15 min');
  assert.equal(kortTid(t(2026, 9, 24, 12), t(2026, 9, 25, 14)), 'i går'); // the night the clock goes back
  assert.equal(versionsTid(t(2026, 11, 30, 8, 4, 9), nu), '08:04:09');
  assert.equal(versionsTid(t(2026, 11, 29, 8, 4), nu), 'i går 08:04');
  assert.equal(versionsTid(t(2025, 11, 29, 8, 4), nu), '29 dec 2025 08:04');
});

test('sizes and kinds', () => {
  assert.deepEqual([0, 999, 1500, 45678, 2.5e6, 3e9].map(storlekText), ['0 B', '999 B', '1,5 kB', '46 kB', '2,5 MB', '3,0 GB']);
  const v = [{ namn: 'a.PNG' }, { namn: 'x.txt' }, { namn: 'index.html' }], p = { typ: 'sida', versioner: v };
  assert.deepEqual(v.map((x) => typAv(p, x)), ['bild', 'text', 'sida']);
  assert.equal(typAv({ typ: 'adress', versioner: [] }, { namn: 'http://localhost/a.png' }), 'adress');
});

test('zoom keeps the point under the pointer, fit centres and does not enlarge', () => {
  const f = { skala: 0.5, x: 10, y: 20 }, e = zooma(f, 2, 110, 70);
  assert.equal((110 - f.x) / f.skala, (110 - e.x) / e.skala);
  assert.equal((70 - f.y) / f.skala, (70 - e.y) / e.skala);
  assert.deepEqual(passa(1000, 500, 100, 100), { skala: 1, x: 450, y: 200 });
  assert.deepEqual(passa(1000, 500, 2000, 1000), { skala: 0.5, x: 0, y: 0 });
  assert.equal(passa(1000, 500, 100, 100, true).skala, 5);
});

// ---- Markdown ----
const TAGGAR = new Set('p h1 h2 h3 h4 h5 h6 pre code ul ol li blockquote hr br strong em del a span div table thead tbody tr th td'.split(' '));
const ga = (n, f) => { for (const x of n) { f(x); if (Array.isArray(x)) ga(x[2], f); } };
const text = (n) => n.map((x) => (typeof x === 'string' ? x : text(x[2]))).join('');

test('markdown: the usual parts', () => {
  const t = mdTrad('# Hej *du*\n\nEn **fet** och `kod <b>` rad\nsom fortsätter.  \nNy rad\n\n- ett\n- två\n  - inne\n\n3. tre\n4. fyra\n\n> citat\n> mer\n\n```js\nconst a = "<i>";\n```\n\n| A | B |\n|---|--:|\n| 1 | 2 |\n\n---\n[länk](https://ex.se/a_(b)) https://ex.se/x.');
  assert.deepEqual(t.map((x) => x[0]), ['h1', 'p', 'ul', 'ol', 'blockquote', 'pre', 'div', 'hr', 'p']);
  assert.deepEqual(t[0][2], ['Hej ', ['em', {}, ['du']]]);
  assert.deepEqual(t[1][2], ['En ', ['strong', {}, ['fet']], ' och ', ['code', {}, ['kod <b>']], ' rad som fortsätter.', ['br', {}, []], 'Ny rad']);
  assert.deepEqual(t[2][2][1], ['li', {}, ['två', ['ul', {}, [['li', {}, ['inne']]]]]]);
  assert.equal(t[3][1].start, '3');
  assert.deepEqual(t[5][2], [['code', {}, ['const a = "<i>";']]]);
  assert.deepEqual(t[6][2][0][2][1][2][0][2][1], ['td', { class: 'md-right' }, ['2']]);
  assert.deepEqual(t[8][2], [['a', { href: 'https://ex.se/a_(b)' }, ['länk']], ' ', ['a', { href: 'https://ex.se/x' }, ['https://ex.se/x']], '.']);
  assert.equal(text(mdTrad('snake_case_namn och 2 * 3 * 4')), 'snake_case_namn och 2 * 3 * 4');
  assert.equal(mdTrad('- [x] gjord\n- [ ] kvar')[0][2][0][2][0][1].class, 'md-ruta md-gjord');
  assert.equal(text(mdTrad('- a\n\n  mer\n- b\n\nslut')), 'amerbslut');
});

test('markdown: nothing in the text becomes markup or a dangerous link', () => {
  const onda = [
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '# <svg/onload=alert(1)>', '- <iframe src="javascript:alert(1)">', '| <b> | <i> |\n|--|--|\n| <script> | x |',
    '[x](javascript:alert(1))', '[x](JaVaScRiPt:alert(1))', '[x](java\nscript:alert(1))', '[x](data:text/html,<script>alert(1)</script>)', '[x](vbscript:x)', '[x](file:///etc/passwd)', '[x](//ond.se)', '[x](\u0001javascript:alert(1))',
    '![x](javascript:alert(1))', '![x](https://ond.se/spion.png)', '[x](https://ex.se/"onmouseover="alert(1))', '<https://ex.se/"><script>alert(1)</script>>', '<javascript:alert(1)>', '[![x](y)](javascript:alert(1))',
    '```"><script>\n</code></pre><script>alert(1)</script>\n```', '[x]: javascript:alert(1)\n[x]', '**<script>**', '`<script>`',
  ];
  for (const o of onda) {
    ga(mdTrad(o), (n) => {
      if (typeof n === 'string') return;
      assert.ok(TAGGAR.has(n[0]), `${n[0]} from ${o}`);
      for (const [k, v] of Object.entries(n[1])) {
        assert.ok(['href', 'class', 'start'].includes(k), `${k} from ${o}`);
        if (k === 'href') assert.match(v, /^(https?:\/\/|mailto:)[^"<>\s]*$/, o);
        if (k === 'class') assert.match(v, /^md-[a-z -]+$/, o);
      }
    });
  }
  assert.equal(text(mdTrad('<script>alert(1)</script>')), '<script>alert(1)</script>');
  for (const u of ['javascript:1', ' javascript:1', 'data:x', 'blob:x', '/a', 'a.md', '']) assert.equal(sakerLank(u), null);
});

test('markdown: hard input ends, and soon', () => {
  const t0 = Date.now();
  for (const s of ['*'.repeat(20000), '['.repeat(20000), '`'.repeat(20001), '> '.repeat(3000), '_a'.repeat(10000), '- '.repeat(3000), `${'  '.repeat(50)}- x\n`.repeat(500), '|'.repeat(5000), '~~'.repeat(9000), '![('.repeat(5000), '- a\n\n'.repeat(5000)]) mdTrad(s);
  assert.ok(Date.now() - t0 < 5000, `${Date.now() - t0} ms`);
});

test('markdown: a list is only airy when its own points have blank lines between them', () => {
  const klass = (s) => mdTrad(s).map((x) => x[1].class || '');
  assert.deepEqual(klass('- a\n- b\n\n1. c\n2. d'), ['', '']);
  assert.deepEqual(klass('- a\n\n- b'), ['md-luftig']);
  assert.equal(mdTrad('- a\n\n- b\n\ntext')[0][2].length, 2);
});

test('odd long texts are read in reasonable time', () => {
  const N = 4e5, r = (t) => t.repeat(Math.ceil(N / t.length)).slice(0, N);
  const prov = { staket: `${'`'.repeat(3)}${r('a')}${'`'}`, vagor: `${r('~')}${'`'}`, vagor2: r('~'), bakat: r('`'), bakat2: r('` '), punkter: r('- a\n\n'), punkter2: r('- a\n'), tomt: `- a\n${r('\n')}`, mellanslag: `# ${r(' ')}x`, mellan2: `-${r(' ')}x|\n-${r(' ')}x|`,
    stjarnor: r('*a '), stjarnor2: r('**a'), streck: r('_a '), hakar: r('['), hakar2: r('[a]('), bild: r('![a](b'), adress: r('http://a '), citat: r('> '), citat2: r('>'), tabell: r('|-'), tabell2: `a|b\n-|-\n${r('a|b\n')}`, tilde: r('~~a '), mindre: r('<http://') };
  for (const [namn, t] of Object.entries(prov)) { const s = performance.now(); mdTrad(t); const ms = performance.now() - s; assert.ok(ms < 1500, `${namn}: ${Math.round(ms)} ms`); }
});

test('headings, code, fences and line breaks after the rewrite', () => {
  assert.deepEqual(mdTrad('## Rubrik ##'), [['h2', {}, ['Rubrik']]]);
  assert.deepEqual(mdTrad('# C#'), [['h1', {}, ['C#']]]);
  assert.deepEqual(mdTrad('a `` x`y `` b `c`'), [['p', {}, ['a ', ['code', {}, ['x`y']], ' b ', ['code', {}, ['c']]]]]);
  assert.deepEqual(mdTrad('a `b'), [['p', {}, ['a `b']]]);
  assert.deepEqual(mdTrad('```js\n a\n~~~\n```\nb'), [['pre', {}, [['code', {}, [' a\n~~~']]]], ['p', {}, ['b']]]);
  assert.deepEqual(mdTrad('a  \nb'), [['p', {}, ['a', ['br', {}, []], 'b']]]);
});
