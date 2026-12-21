// Moving between screens. In the app added to the iPhone home screen, every change
// of address makes iOS forget the microphone permission and ask again. So there
// the address stays as it is and Picky keeps the current screen itself. In a
// browser the address changes as usual, so links and the back button work.
const installed = globalThis.matchMedia?.('(display-mode: standalone)').matches || globalThis.navigator?.standalone === true;
let here = location.hash;
const moves = new Set();

// The current screen's address, like '#song/lola'.
export const where = () => (installed ? here : location.hash);

// Go to a screen. replace: the step back skips the screen we leave (browser only).
export function go(hash, { replace = false } = {}) {
  if (!installed) {
    if (replace) location.replace(hash);
    else location.hash = hash;
    return;
  }
  here = hash;
  moves.forEach((f) => f());
}

// Called on every move to another screen.
export function onMove(f) { moves.add(f); }

addEventListener('hashchange', () => { here = location.hash; moves.forEach((f) => f()); });
// Links to a screen: in the installed app, move without touching the address.
// This runs inside the tap, so a screen that needs the microphone can ask for it at once.
if (installed) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || a.target || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  }, true);
}
