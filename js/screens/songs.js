// The library: search, filter, sort.
import { $, $$, app, esc, onTap } from '../ui/dom.js';
import { store, save, toggleFavourite, setInstrument } from '../store.js';
import { allSongs, view } from '../songs.js';
import { waveHeader } from '../ui/art.js';
import { coverOf, coverHidden, findCover } from '../covers.js';
import { drawn, button, iconButton, toggle, setTicked, select, pressOne, favouriteButton, levelTag, capoTag, emptyState, coverArt, tabBar, levelPicker, levelSlider, instrumentSwitch, instrumentPicks, countChip } from '../ui/components.js';

const FILTERS = {
  barre: ['No barre chords', (v) => !v.level.barres.length],
  nocapo: ['No capo', (v) => !v.capo],
  known: ['Chords I know', (v) => v.unique.every((n) => store.known[v.inst].includes(n))],
  fav: ['Favourites', (v) => v.fav],
};
const byTitle = (a, b) => (a.meta.title ?? '').localeCompare(b.meta.title ?? '');
const SORTS = {
  recent: ['Recently played', (a, b) => b.played - a.played || byTitle(a, b)],
  easy: ['Easiest first', (a, b) => a.level.level - b.level.level || a.level.barres.length - b.level.barres.length || a.unique.length - b.unique.length || byTitle(a, b)],
  title: ['Title', byTitle],
  artist: ['Artist', (a, b) => (a.meta.artist ?? '').localeCompare(b.meta.artist ?? '') || byTitle(a, b)],
};

let query = ''; // kept while the app is open
let scrolled = 0;

const row = (v) => `<li><a href="#song/${esc(v.id)}">${coverHidden(v.id) ? '' : `<span class="art" data-cover="${esc(v.id)}">${coverArt(coverOf(v.id))}</span>`}<div class="row-text"><h2>${esc(v.meta.title)}</h2><p class="small">${esc(v.meta.artist)}</p>
  <div class="meta">${levelTag(v.level.level)}${capoTag(v.capo)}${v.meta.instrument === 'both' ? '<span class="small">Guitar and ukulele</span>' : ''}</div></div></a>${favouriteButton(v.id, v.fav, v.meta.title)}</li>`;

// The less used filters sit behind one button that counts how many are on.
function moreButton() {
  const on = Object.keys(FILTERS).filter((k) => store.lib[k]).length;
  return countChip('Filters', on, { id: 'filters', 'aria-expanded': String(!!store.lib.more), 'aria-controls': 'more' });
}

// The library shows guitar songs, ukulele songs or both: each is on or off, at least one on.
const INSTS = ['guitar', 'ukulele'];
const shows = () => { const p = Array.isArray(store.lib.plays) ? store.lib.plays.filter((x) => INSTS.includes(x)) : []; return p.length ? p : INSTS; };

function matches(v) {
  const L = store.lib;
  const own = v.meta.instrument ?? 'guitar';
  if (own !== 'both' && !shows().includes(own)) return false;
  if (L.level && v.level.level > L.level) return false;
  if (Object.entries(FILTERS).some(([k, [, test]]) => L[k] && !test(v))) return false;
  const q = query.trim().toLowerCase();
  return !q || `${v.meta.title} ${v.meta.artist}`.toLowerCase().includes(q) || v.unique.some((n) => n.toLowerCase() === q);
}

function nothing(all) {
  const clear = button('Clear filters', { id: 'clear' });
  if (store.lib.fav && !all.some((v) => v.fav)) return emptyState('No favourites yet', 'Tap the heart on a song.', clear, 'favourites');
  if (store.lib.known && !store.known.guitar.length && !store.known.ukulele.length) return emptyState('No chords learned yet', 'Mark the chords you can play under Chords, at the bottom.', clear, 'chords');
  return emptyState('No songs match', 'Try fewer filters.', clear, 'nothing');
}

function drawRows() {
  const all = allSongs().map(view);
  const list = all.filter(matches).sort((SORTS[store.lib.sort] ?? SORTS.recent)[1]);
  $('#count').innerHTML = `<span class="num">${list.length}</span> song${list.length === 1 ? '' : 's'}`;
  $('#rows').innerHTML = list.map(row).join('');
  $('#none').innerHTML = list.length ? '' : nothing(all);
  fillCovers(list);
}

// Covers not looked up yet, a few at a time.
async function fillCovers(list) {
  for (const v of list.filter((x) => !coverOf(x.id) && !coverHidden(x.id))) {
    const c = await findCover(v);
    const spot = $(`[data-cover="${CSS.escape(v.id)}"]`);
    if (c && spot) spot.innerHTML = coverArt(c);
  }
}

export function songsScreen() {
  const L = store.lib;
  const change = (key, value) => { L[key] = value; save(); drawRows(); };
  app.innerHTML = `<main class="scroll" id="lib" tabindex="-1">
    <header class="lib-head">${waveHeader()}<h1 tabindex="-1">Picky</h1>${iconButton('plus', 'Add song', { solid: true, href: '#add' })}</header>
    <div class="lib-tools">
      ${instrumentPicks(shows())}${levelPicker(L.level ?? 0)}
      <div class="lib-row"><label class="search">${drawn('search')}<input class="field" id="q" type="search" placeholder="Song, artist, chord" aria-label="Search title, artist or chord" value="${esc(query)}" autocomplete="off"></label>${moreButton()}</div>
      <div class="chips" id="more" ${L.more ? '' : 'hidden'}>${Object.entries(FILTERS).map(([k, [text]]) => toggle(text, L[k], { 'data-filter': k })).join('')}</div>
    </div>
    <div class="list-head"><span id="count" class="small" role="status"></span>${select(Object.entries(SORTS).map(([k, [t]]) => [k, t]), L.sort, { id: 'sort', cls: 'sort', 'aria-label': 'Sort by' })}</div>
    <ul class="rows" id="rows"></ul><div id="none"></div></main>${tabBar('songs')}`;
  drawRows();
  const lib = $('#lib');
  lib.scrollTop = scrolled;
  lib.addEventListener('scroll', () => { scrolled = lib.scrollTop; }, { passive: true });
  // Waits for a short pause in typing before it filters again.
  let typing = 0;
  $('#q').addEventListener('input', (e) => { query = e.target.value; clearTimeout(typing); typing = setTimeout(drawRows, 150); });
  $('#sort').addEventListener('change', (e) => change('sort', e.target.value));
  onTap(lib, {
    '[data-inst]': (b) => {
      const k = b.dataset.inst, now = shows();
      let p = now.includes(k) ? now.filter((x) => x !== k) : [...now, k];
      if (!p.length) p = INSTS.filter((x) => x !== k); // turning off the last one swaps to the other
      store.lib.plays = p;
      delete store.lib.show;
      // One instrument on: that is the one he plays, for chord shapes and songs for both.
      if (p.length === 1) setInstrument(p[0]);
      save();
      $$('[data-inst]', lib).forEach((x) => x.setAttribute('aria-pressed', String(p.includes(x.dataset.inst))));
      drawRows();
    },
    '[data-filter]': (b) => { const k = b.dataset.filter; change(k, !L[k]); setTicked(b, L[k]); $('#filters').outerHTML = moreButton(); },
    '#filters': () => { L.more = !L.more; save(); $('#more').hidden = !L.more; $('#filters').outerHTML = moreButton(); },
    '[data-fav]': (b) => { b.setAttribute('aria-pressed', toggleFavourite(b.dataset.fav)); if (L.fav) drawRows(); },
    '#clear': () => { store.lib = { sort: L.sort, more: L.more }; query = ''; save(); songsScreen(); },
  });
  levelSlider($('.level-pick', lib), (n) => change('level', n));
}
