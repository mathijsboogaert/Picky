// A song a friend shared as a link: a preview, then one button that saves it
// under its own id, so it lands on the song this phone already has.
import { $, app, esc, onTap } from '../ui/dom.js';
import { store, save, prefs } from '../store.js';
import { isShipped, view, olderCopies } from '../songs.js';
import { readLink, withoutCover, noteFor } from '../share.js';
import { coverOf } from '../covers.js';
import { button, checkChip, chordTile, coverArt, emptyState, levelTag, topBar } from '../ui/components.js';

const BROKEN = {
  broken: ['This link does not work', 'Part of it may be missing. Ask for the song again, or paste the text they sent under Add song.', button('Go to songs', { style: 'main', href: '#songs' })],
  newer: ['This song needs a newer Picky', 'Open Picky while online, wait a moment, then tap the link again.', button('Try again', { style: 'main', id: 'again' })],
  unsupported: ['This phone cannot open Picky links', 'Ask them to send the song as text.', button('Go to songs', { style: 'main', href: '#songs' })],
};

// The same song, apart from the cover and Apple lines a shipped song leaves out.
const same = (a, b) => withoutCover(a).trim() === withoutCover(b).trim();

export function getScreen(data) {
  let gone = false;
  app.innerHTML = `${topBar('Shared song')}<main class="scroll get" id="get"><p class="small get-wait" role="status">Opening the song</p></main>`;
  const main = $('#get');
  onTap(main, { '#again': () => location.reload() });

  readLink(data).then((got) => {
    if (gone) return;
    if (got.error) { main.innerHTML = emptyState(...BROKEN[got.error]); return; }
    show(got);
  });

  function show({ id, source }) {
    // A preview should not leave settings behind for a song that is not saved.
    const hadPrefs = id in store.prefs;
    const v = view({ id, source });
    if (!hadPrefs) delete store.prefs[id];
    const mine = store.mine.find((s) => s.id === id);
    const shipped = isShipped(id);
    const kind = mine ? (same(mine.source, source) ? 'same' : 'differs') : shipped ? 'shipped' : 'new';
    const older = olderCopies(id, v.meta.title, v.meta.artist);
    const words = v.song.lines.some((l) => l.type === 'line' && !l.bare);
    // On iPhone a link opens in Safari, which keeps its own songs apart from the home screen app.
    const safari = /iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.standalone === false;
    const emptyHere = !store.mine.length && !Object.values(store.prefs).some((p) => p && Object.keys(p).length);
    const copyFirst = safari && emptyHere && (kind === 'new' || kind === 'shipped');

    const RULES = {
      new: ['', 'Add to my songs', button('Not now', { id: 'leave' })],
      shipped: ['Becomes your version of this song. Favourites and settings stay.', 'Use this version', button('Not now', { id: 'leave' })],
      same: ['You already have this version.', 'Open song', ''],
      differs: ['You have your own version. This one replaces it.', 'Replace mine', button('Keep mine', { id: 'keep' })],
    };
    const [rule, action, second] = RULES[kind];
    const mainButton = copyFirst ? button('Add here in Safari', { id: 'take' }) : button(action, { style: 'main', id: 'take' });
    const cover = shipped ? coverOf(id) : null;

    main.innerHTML = `<section class="shared">
      <div class="shared-head">${cover ? coverArt(cover) : ''}<div><h2>${esc(v.meta.title ?? 'Song')}</h2>${v.meta.artist ? `<p class="small">${esc(v.meta.artist)}</p>` : ''}</div></div>
      <div class="shared-meta">${levelTag(v.level.level)}<span class="small">${words ? 'With words' : 'Chords only'}</span></div>
      <div class="shared-chords">${v.unique.map((n) => chordTile(n)).join('')}</div>
    </section>
    ${rule ? `<p class="get-rule">${rule}</p>` : ''}
    ${older.length ? checkChip('songs', older.length > 1 ? 'Also remove my older pasted copies' : 'Also remove my older pasted copy', true, { id: 'older' }) : ''}
    ${safari ? `<div class="get-safari"><p class="small">Using Picky from your home screen? It keeps its own songs. Copy this link, open Picky, tap Add song, then Paste.</p>${button('Copy link', { style: copyFirst ? 'main' : 'plain', id: 'copy' })}<p class="small" id="copied" role="status"></p></div>` : ''}
    <div class="get-actions">${mainButton}${second}</div>
    <p class="err" id="err" role="alert"></p>`;
    // Copy link goes first when it is the main thing to do.
    if (copyFirst) main.insertBefore($('.get-safari', main), $('.get-actions', main));
    else if (safari) main.append($('.get-safari', main));

    onTap(main, {
      '#older': (b) => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'),
      '#leave': () => location.replace('#songs'),
      '#keep': () => location.replace(`#song/${id}`),
      '#copy': async () => {
        try { await navigator.clipboard.writeText(location.href); $('#copied').textContent = 'Copied. Now open Picky from your home screen.'; } catch { $('#copied').textContent = 'Press and hold the link in your message to copy it.'; }
      },
      '#take': () => {
        const drop = $('#older')?.getAttribute('aria-pressed') === 'true' ? new Set(older.map((s) => s.id)) : new Set();
        if (kind === 'same' && !drop.size) { location.replace(`#song/${id}`); return; }
        const before = store.mine;
        const wasFav = [...drop].some((x) => store.prefs[x]?.fav);
        store.mine = [...store.mine.filter((s) => s.id !== id && !drop.has(s.id)), kind === 'same' ? mine : { id, source }];
        if (wasFav) prefs(id).fav = true;
        if (!save()) { store.mine = before; $('#err').textContent = 'Phone full. Song not saved.'; return; }
        navigator.storage?.persist?.().catch(() => {});
        if (kind === 'differs') noteFor(id, 'replaced', mine.source);
        location.replace(`#song/${id}`);
      },
    });
  }
  return () => { gone = true; };
}
