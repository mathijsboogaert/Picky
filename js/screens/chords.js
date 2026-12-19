// My chords: every chord he has learned, and the ones in his songs still to learn.
import { $, $$, app, esc, onTap } from '../ui/dom.js';
import { store, setInstrument } from '../store.js';
import { allSongs, view } from '../songs.js';
import { parseChord, hardestPair } from '../music.js';
import { timeline, beatsInBar } from '../chordpro.js';
import { topBar, instrumentSwitch, pressOne, chordCard, chordTile, emptyState, tabBar, pairRow, quietLinks, drawn, button, sheet, setTicked } from '../ui/components.js';
import { chordPanel } from '../ui/chord-panel.js';
import { changeTrainer } from './trainer.js';

// The hardest change of each of his songs for this instrument; the three hardest, each pair once.
function hardestPairs(inst) {
  const best = new Map();
  for (const v of allSongs().map(view).filter((x) => x.inst === inst)) {
    const pair = hardestPair(timeline(v.song).map((e) => (e.rest ? e : { ...e, name: v.show(e.name) })), inst);
    if (!pair) continue;
    const same = [pair.a, pair.b].sort().join('|');
    const had = best.get(same);
    if (!had || pair.cost > had.cost || (pair.cost === had.cost && pair.count > had.count)) {
      best.set(same, { ...pair, song: v.meta.title ?? '', capo: v.capo, tempo: parseFloat(v.meta.tempo) || 90, perBar: beatsInBar(v.meta.time) });
    }
  }
  return [...best.values()].sort((p, q) => q.cost - p.cost || q.count - p.count).slice(0, 3);
}
// A pair's best, whichever way round it was played.
const bestOf = (inst, a, b) => store.best[inst][`${a}>${b}`] ?? store.best[inst][`${b}>${a}`];
const keyOf = (inst, a, b) => (store.best[inst][`${b}>${a}`] !== undefined ? `${b}>${a}` : `${a}>${b}`);

const order = (a, b) => (parseChord(a)?.root ?? 0) - (parseChord(b)?.root ?? 0) || a.localeCompare(b);

export function chordsScreen() {
  app.innerHTML = `<div class="screen">${topBar('My chords', { back: null })}<main class="scroll paper" id="mine" tabindex="-1"></main>${tabBar('chords')}</div>`;
  const main = $('#mine');

  let pairs = [];
  const train = (pr) => changeTrainer({ pair: { a: pr.a, b: pr.b, key: keyOf(store.inst, pr.a, pr.b) }, inst: store.inst, capo: pr.capo ?? 0, tempo: pr.tempo ?? 90, perBar: pr.perBar ?? 4, done: draw });

  // Any two chords: tap two, then Start.
  function pickTwo() {
    const inst = store.inst;
    const names = [...new Set([...store.known[inst], ...allSongs().map(view).filter((v) => v.inst === inst).flatMap((v) => v.unique)])].sort(order);
    let chosen = [];
    const panel = sheet.open('Pick two chords', `<p class="small">Tap the two chords you want to switch between.</p>
      <div class="choose pick-two">${names.map((n) => `<button type="button" data-two="${esc(n)}" aria-pressed="false" aria-label="${esc(n)}">${chordTile(n, 'mid')}</button>`).join('')}</div>
      ${button('Start', { style: 'main', icon: 'trainer', id: 'two-start', disabled: true })}`);
    onTap(panel, {
      '[data-two]': (b) => {
        const n = b.dataset.two;
        chosen = chosen.includes(n) ? chosen.filter((x) => x !== n) : [...chosen, n].slice(-2);
        panel.querySelectorAll('[data-two]').forEach((x) => setTicked(x, chosen.includes(x.dataset.two)));
        $('#two-start', panel).disabled = chosen.length !== 2;
      },
      '#two-start': () => { const [a, b] = chosen; train({ a, b }); },
    });
  }

  function draw() {
    const inst = store.inst;
    const known = [...store.known[inst]].sort(order);
    const inSongs = new Map();
    for (const v of allSongs().map(view).filter((v) => v.inst === inst)) for (const n of v.unique) if (!known.includes(n)) inSongs.set(n, (inSongs.get(n) ?? 0) + 1);
    const learning = [...inSongs.keys()].sort((a, b) => inSongs.get(b) - inSongs.get(a) || order(a, b));
    pairs = hardestPairs(inst);
    const card = (n, note = '') => `<button type="button" data-chord="${esc(n)}">${chordCard(n, inst)}${note ? `<em>${note}</em>` : ''}</button>`;
    main.innerHTML = `<div class="chords-page">
      ${instrumentSwitch(inst)}
      <section class="practise" aria-labelledby="practise-title">
        <h2 id="practise-title" class="with-icon">${drawn('trainer')}Practise changes</h2>
        ${pairs.length ? `<div class="pair-rows">${pairs.map((pr, i) => pairRow({ ...pr, best: bestOf(inst, pr.a, pr.b) }, i)).join('')}</div>` : ''}
        ${quietLinks('[Pick two chords]', [{ id: 'pick-two' }])}
      </section>
      <p class="small">Tap a chord to choose how you play it, or to mark it learned.</p>
      <h2>Learned <span class="small num">${known.length}</span></h2>
      ${known.length ? `<div class="choose">${known.map((n) => card(n)).join('')}</div>` : emptyState('Nothing learned yet', 'Tap a chord below when you can play it without looking.', '', 'chords')}
      <h2>Still learning <span class="small num">${learning.length}</span></h2>
      <p class="small">From your songs, the most used first.</p>
      <div class="choose">${learning.map((n) => card(n, `<span class="num">${inSongs.get(n)}</span> song${inSongs.get(n) === 1 ? '' : 's'}`)).join('')}</div>
    </div>`;
  }

  onTap(main, {
    '[data-inst]': (b) => { setInstrument(b.dataset.inst); pressOne(b, $$('[data-inst]', main)); draw(); },
    '[data-chord]': (b) => chordPanel(b.dataset.chord, store.inst, draw),
    '[data-pair]': (b) => train(pairs[+b.dataset.pair]),
    '#pick-two': pickTwo,
  });
  draw();
}
