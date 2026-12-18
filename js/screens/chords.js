// My chords: every chord he has learned, and the ones in his songs still to learn.
import { $, $$, app, esc, onTap } from '../ui/dom.js';
import { store, save } from '../store.js';
import { allSongs, view } from '../songs.js';
import { parseChord } from '../music.js';
import { topBar, segmented, pressOne, chordCard, emptyState, tabBar, GUITAR_UKULELE } from '../ui/components.js';
import { chordPanel } from '../ui/chord-panel.js';

const order = (a, b) => (parseChord(a)?.root ?? 0) - (parseChord(b)?.root ?? 0) || a.localeCompare(b);

export function chordsScreen() {
  let inst = (Array.isArray(store.lib.plays) && store.lib.plays.length === 1 ? store.lib.plays[0] : 'guitar');
  app.innerHTML = `<div class="screen">${topBar('My chords', { back: null })}<main class="scroll paper" id="mine" tabindex="-1"></main>${tabBar('chords')}</div>`;
  const main = $('#mine');

  function draw() {
    const known = [...store.known[inst]].sort(order);
    const inSongs = new Map();
    for (const v of allSongs().map(view).filter((v) => v.inst === inst)) for (const n of v.unique) if (!known.includes(n)) inSongs.set(n, (inSongs.get(n) ?? 0) + 1);
    const learning = [...inSongs.keys()].sort((a, b) => inSongs.get(b) - inSongs.get(a) || order(a, b));
    const card = (n, note = '') => `<button type="button" data-chord="${esc(n)}">${chordCard(n, inst)}${note ? `<em>${note}</em>` : ''}</button>`;
    main.innerHTML = `<div class="chords-page">
      ${segmented('inst', GUITAR_UKULELE, inst, 'Instrument')}
      <p class="small">Tap a chord to choose how you play it, or to mark it learned.</p>
      <h2>Learned <span class="small">${known.length}</span></h2>
      ${known.length ? `<div class="choose">${known.map((n) => card(n)).join('')}</div>` : emptyState('Nothing learned yet', 'Tap a chord below when you can play it without looking.', '', 'chords')}
      <h2>Still learning <span class="small">${learning.length}</span></h2>
      <p class="small">From your songs, the most used first.</p>
      <div class="choose">${learning.map((n) => card(n, `${inSongs.get(n)} song${inSongs.get(n) === 1 ? '' : 's'}`)).join('')}</div>
    </div>`;
  }

  onTap(main, {
    '[data-inst]': (b) => { inst = b.dataset.inst; pressOne(b, $$('[data-inst]', main)); draw(); },
    '[data-chord]': (b) => chordPanel(b.dataset.chord, inst, draw),
  });
  draw();
}
