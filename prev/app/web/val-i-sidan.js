// Goes along in a shown page that a question belongs to: elements with data-val="<option>" can be clicked. It only tells PreV which one;
// the answer is sent from PreV's own row below, never from here. __SIDA__ is PreV's own address, filled in by the server.
(() => {
  if (parent === window) return;
  const SIDA = '__SIDA__', alla = () => document.querySelectorAll('[data-val]');
  const stil = document.createElement('style');
  stil.textContent = '[data-val]{cursor:pointer;outline:3px solid transparent;outline-offset:4px;border-radius:6px}[data-val]:hover,[data-val]:focus-visible{outline-color:#5b9cff}[data-val][aria-pressed="true"]{outline-color:#ff7a45}';
  document.head.append(stil);
  const valj = (e) => {
    const v = e.target.closest?.('[data-val]');
    if (!v || (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); e.stopPropagation();
    parent.postMessage({ prevVal: v.dataset.val }, SIDA);
  };
  document.addEventListener('click', valj, true);
  document.addEventListener('keydown', valj, true);
  addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== SIDA || !e.data || !('prevVald' in e.data)) return;
    for (const v of alla()) v.setAttribute('aria-pressed', String(v.dataset.val === e.data.prevVald));
  });
  for (const v of alla()) { if (v.tabIndex < 0) v.tabIndex = 0; if (!v.matches('button, a, input')) v.setAttribute('role', 'button'); }
  parent.postMessage({ prevRedo: true }, SIDA);
})();
