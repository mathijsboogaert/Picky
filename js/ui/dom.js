// Small DOM helpers shared by every screen.
export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const app = $('#app');
export const say = (text) => { $('#say').textContent = text; };
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Runs the first matching action: { '[data-x]': (button) => ... }
export function onTap(el, actions) {
  el.addEventListener('click', (e) => {
    for (const [selector, run] of Object.entries(actions)) {
      const hit = e.target.closest(selector);
      if (hit && el.contains(hit) && !hit.disabled) { run(hit); return; }
    }
  });
}

let wake = null;
export async function stayAwake(on) {
  try {
    if (on) wake ??= await navigator.wakeLock?.request('screen');
    else { const w = wake; wake = null; await w?.release(); }
  } catch { wake = null; }
}
