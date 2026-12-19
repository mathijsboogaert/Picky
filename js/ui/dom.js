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

// The screen lock while playing. The request is kept from the moment it is
// made, so two quick calls never ask twice or leave a lock behind.
let wake = null; // a promise of the lock, or null
export function stayAwake(on) {
  if (on) {
    if (!wake && navigator.wakeLock) {
      const asked = navigator.wakeLock.request('screen').then((lock) => {
        // The phone lets go of it when Picky goes to the background.
        lock.addEventListener?.('release', () => { if (wake === asked) wake = null; });
        return lock;
      }, () => { if (wake === asked) wake = null; return null; });
      wake = asked;
    }
    return wake ?? Promise.resolve(null);
  }
  const asked = wake;
  wake = null;
  return (asked ?? Promise.resolve(null)).then((lock) => lock?.release()).catch(() => {});
}
