// Picky: the interface.
import * as M from './music.js';
import * as S from './chordpro.js';
import { Mic, rms, detectPitch, chroma } from './audio.js';
import { Follower } from './follow.js';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const app = $('#app');
const sheet = $('#sheet');
const say = (t) => { $('#say').textContent = t; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- Saved on this phone ----------

const KEY = 'picky';
const store = Object.assign(
  { mine: [], prefs: {}, known: { guitar: [], ukulele: [] }, size: 22, lib: { inst: 'all', sort: 'recent' }, tuner: { inst: 'guitar', low: false } },
  (() => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } })(),
);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch { return false; }
}
const prefs = (id) => (store.prefs[id] ??= {});

// ---------- Songs ----------

let shipped = [];
const parsed = new Map();
const allSongs = () => {
  const mine = new Set(store.mine.map((s) => s.id));
  return [...shipped.filter((s) => !mine.has(s.id)), ...store.mine.map((s) => ({ ...s, mine: true }))];
};
function load(entry) {
  let p = parsed.get(entry.source);
  if (!p) {
    const song = S.parseSong(entry.source);
    p = { song, names: S.chordNames(song), perLine: S.chordsPerLine(song) };
    parsed.set(entry.source, p);
  }
  return { ...entry, ...p, meta: p.song.meta };
}

// A song as it is played now: instrument, capo and key applied.
function view(entry, wanted) {
  const s = load(entry);
  const p = prefs(s.id);
  const own = s.meta.instrument;
  const fallback = own === 'ukulele' ? 'ukulele' : own === 'both' && wanted && wanted !== 'all' ? wanted : 'guitar';
  const inst = p.inst ?? fallback;
  const baseCapo = clamp(parseInt(s.meta.capo, 10) || 0, 0, 11);
  const capo = p.capo ?? baseCapo;
  const steps = p.steps ?? 0;
  const key = s.meta.key ?? null;
  const shapeKey = M.guessKey(s.names);
  const flats = M.prefersFlats(steps ? M.transposeChord(shapeKey ?? 'C', steps, true) : shapeKey);
  const show = (n) => M.transposeChord(n, steps, flats);
  const names = s.names.map(show);
  const unique = [...new Set(names)];
  const auto = M.difficulty(names, { instrument: inst, perLine: s.perLine });
  const set = parseInt(s.meta.level, 10);
  const level = set >= 1 && set <= 5 && !steps && inst === fallback ? { ...auto, level: set } : auto;
  return { ...s, inst, capo, baseCapo, steps, key, show, names, unique, level, fav: !!p.fav, played: p.played ?? 0 };
}
const soundsLike = (v) => {
  const shape = v.unique[0] ?? 'G';
  const real = M.transposeChord(shape, v.capo, M.prefersFlats(M.transposeChord(shape, v.capo, true)));
  return `Play ${shape}, sounds like ${real}`;
};

// ---------- Small pieces ----------

const ICON = {
  back: '<path d="M15 4 7 12l8 8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M12 20S3.5 14.8 3.5 8.9A4.6 4.6 0 0 1 12 6.500a4.6 4.6 0 0 1 8.5 2.400C20.5 14.8 12 20 12 20Z"/>',
  more: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const LEVELS = ['', 'Very easy', 'Easy', 'Medium', 'Hard', 'Very hard'];
const levelTag = (n) => `<span class="level"><span class="neck" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>${LEVELS[n]}</span>`;
const capoTag = (n) => `<span class="capo"><svg viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.6"><path d="M2.5 0v16M6.2 0v16M9.8 0v16M13.5 0v16"/><rect y="5" width="16" height="6" rx="2" fill="currentColor" stroke="none"/></svg>Capo ${n}</span>`;
const seg = (name, options, value, label) => `<div class="seg" role="group" aria-label="${label}">${options.map(([v, t]) => `<button type="button" data-${name}="${v}" aria-pressed="${v === value}">${t}</button>`).join('')}</div>`;

function diagram(name, inst) {
  const shape = M.chordShape(name, inst);
  if (!shape) return '<svg viewBox="0 0 80 88" aria-hidden="true"></svg>';
  const n = shape.frets.length;
  const held = shape.frets.filter((f) => f);
  const top = Math.max(0, ...held);
  const base = top > 4 ? Math.min(...held) : 1;
  const gap = n === 6 ? 12 : 17;
  const left = 40 - ((n - 1) * gap) / 2;
  const x = (i) => left + i * gap;
  const y = (f) => 14 + (f - base) * 17 + 8.5;
  let g = `<g stroke="currentColor" stroke-width="1.3">${Array.from({ length: n }, (_, i) => `<path d="M${x(i)} 14v68"/>`).join('')}${[0, 1, 2, 3, 4].map((i) => `<path d="M${x(0)} ${14 + i * 17}H${x(n - 1)}"/>`).join('')}</g>`;
  g += base === 1 ? `<path d="M${x(0) - 1} 13H${x(n - 1) + 1}" stroke="currentColor" stroke-width="4.5"/>` : `<text x="${x(0) - 7}" y="27" font-size="12" font-weight="800" text-anchor="end" fill="currentColor">${base}</text>`;
  if (shape.barre) g += `<path d="M${x(shape.barre.from)} ${y(shape.barre.fret)}H${x(shape.barre.to)}" stroke="currentColor" stroke-width="11" stroke-linecap="round"/>`;
  shape.frets.forEach((f, i) => {
    if (f === null) g += `<path d="M${x(i) - 3} 3l6 6m0-6-6 6" stroke="currentColor" stroke-width="1.6"/>`;
    else if (f === 0) g += `<circle cx="${x(i)}" cy="6" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
    else {
      g += `<circle cx="${x(i)}" cy="${y(f)}" r="6.2" fill="currentColor"/>`;
      if (shape.fingers[i]) g += `<text class="f" x="${x(i)}" y="${y(f) + 3.4}" font-size="9.5" font-weight="800" text-anchor="middle">${shape.fingers[i]}</text>`;
    }
  });
  const words = shape.frets.map((f) => (f === null ? 'muted' : f || 'open')).join(', ');
  return `<svg class="dia" viewBox="${base > 1 ? -4 : 2} 0 ${base > 1 ? 82 : 76} 86" role="img" aria-label="${esc(name)} shape: ${words}">${g}</svg>`;
}

function fit(el, max, width) {
  el.style.fontSize = `${max}px`;
  const r = el.scrollWidth;
  if (r > width) el.style.fontSize = `${Math.max(14, Math.floor((max * width) / r))}px`;
}

function openSheet(html, title) {
  sheet.innerHTML = `<div class="panel"><header><h2 id="sheet-title">${title}</h2><button class="btn quiet" data-close>Done</button></header>${html}</div>`;
  sheet.setAttribute('aria-labelledby', 'sheet-title');
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close]')) sheet.close(); });

let wake = null;
async function stayAwake(on) {
  try {
    if (on) wake ??= await navigator.wakeLock?.request('screen');
    else { const w = wake; wake = null; await w?.release(); }
  } catch { wake = null; }
}

// ---------- Screen: songs ----------

let libScroll = 0;
let query = '';

function songsScreen() {
  const L = store.lib;
  app.innerHTML = `
  <main class="scroll" id="lib" tabindex="-1">
    <header class="lib-head"><h1 tabindex="-1">Picky</h1><a class="btn" href="#tuner">Tuner</a><a class="icon" href="#add" aria-label="Add song">${icon('plus')}</a></header>
    <div class="lib-tools">
      ${seg('inst', [['all', 'All'], ['guitar', 'Guitar'], ['ukulele', 'Ukulele']], L.inst, 'Instrument')}
      <input class="field" id="q" type="search" placeholder="Search title, artist or chord" aria-label="Search title, artist or chord" value="${esc(query)}" autocomplete="off">
      <div class="chips">
        ${[['barre', 'No barre chords'], ['nocapo', 'No capo'], ['known', 'Chords I know'], ['fav', 'Favourites']].map(([k, t]) => `<button class="chip" data-f="${k}" aria-pressed="${!!L[k]}">${t}</button>`).join('')}
        <select class="chip ${L.level ? 'on' : ''}" id="level" aria-label="Level">${['Any level', ...LEVELS.slice(1)].map((t, i) => `<option value="${i}" ${i === (L.level ?? 0) ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div>
    </div>
    <section class="list"><div class="list-head"><span id="count" class="small" role="status"></span>
      <select class="sort" id="sort" aria-label="Sort by">${[['recent', 'Recently played'], ['easy', 'Easiest first'], ['title', 'Title'], ['artist', 'Artist']].map(([v, t]) => `<option value="${v}" ${v === L.sort ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <ul class="rows" id="rows"></ul><div id="none"></div></section>
  </main>`;
  drawRows();
  const lib = $('#lib');
  lib.scrollTop = libScroll;
  lib.addEventListener('scroll', () => { libScroll = lib.scrollTop; }, { passive: true });
  $('#q').addEventListener('input', (e) => { query = e.target.value; drawRows(); });
  $('#level').addEventListener('change', (e) => { L.level = +e.target.value; e.target.classList.toggle('on', !!L.level); save(); drawRows(); });
  $('#sort').addEventListener('change', (e) => { L.sort = e.target.value; save(); drawRows(); });
  lib.addEventListener('click', (e) => {
    const inst = e.target.closest('[data-inst]');
    const f = e.target.closest('[data-f]');
    const fav = e.target.closest('[data-fav]');
    if (inst) { L.inst = inst.dataset.inst; $$('[data-inst]', lib).forEach((b) => b.setAttribute('aria-pressed', b === inst)); save(); drawRows(); }
    if (f) { L[f.dataset.f] = !L[f.dataset.f]; f.setAttribute('aria-pressed', L[f.dataset.f]); save(); drawRows(); }
    if (fav) { toggleFav(fav.dataset.fav, fav); if (L.fav) drawRows(); }
    if (e.target.closest('#clear')) { Object.assign(L, { inst: 'all', barre: false, nocapo: false, known: false, fav: false, level: 0 }); query = ''; save(); songsScreen(); }
  });
}

function toggleFav(id, btn) {
  const p = prefs(id);
  p.fav = !p.fav;
  btn.setAttribute('aria-pressed', p.fav);
  save();
}

function drawRows() {
  const L = store.lib;
  const q = query.trim().toLowerCase();
  const all = allSongs();
  const list = all.map((s) => view(s, L.inst)).filter((v) => {
    const own = v.meta.instrument ?? 'guitar';
    if (L.inst !== 'all' && own !== L.inst && own !== 'both') return false;
    if (L.barre && v.level.barres.length) return false;
    if (L.nocapo && v.capo) return false;
    if (L.level && v.level.level !== L.level) return false;
    if (L.fav && !v.fav) return false;
    if (L.known && !v.unique.every((n) => store.known[v.inst].includes(n))) return false;
    return !q || `${v.meta.title} ${v.meta.artist}`.toLowerCase().includes(q) || v.unique.some((n) => n.toLowerCase() === q);
  });
  const title = (a, b) => (a.meta.title ?? '').localeCompare(b.meta.title ?? '');
  list.sort({
    recent: (a, b) => b.played - a.played || title(a, b),
    easy: (a, b) => a.level.level - b.level.level || a.level.barres.length - b.level.barres.length || a.unique.length - b.unique.length || title(a, b),
    title,
    artist: (a, b) => (a.meta.artist ?? '').localeCompare(b.meta.artist ?? '') || title(a, b),
  }[L.sort] ?? title);
  $('#count').textContent = `${list.length} song${list.length === 1 ? '' : 's'}`;
  $('#rows').innerHTML = list.map((v) => `<li><a href="#song/${esc(v.id)}"><h2>${esc(v.meta.title)}</h2><p class="small">${esc(v.meta.artist)}</p>
    <div class="meta">${levelTag(v.level.level)}${v.capo ? capoTag(v.capo) : ''}<span class="small">${{ guitar: 'Guitar', ukulele: 'Ukulele', both: 'Guitar and ukulele' }[v.meta.instrument] ?? 'Guitar'}</span></div></a>
    <button class="icon" data-fav="${esc(v.id)}" aria-pressed="${v.fav}" aria-label="Favourite: ${esc(v.meta.title)}">${icon('heart')}</button></li>`).join('');
  const favs = all.some((s) => prefs(s.id).fav);
  const none = L.fav && !favs ? ['No favourites yet', 'Tap the heart on a song.']
    : L.known && !store.known.guitar.length && !store.known.ukulele.length ? ['No chords learned yet', 'Open a song and tap a chord shape.'] : ['No songs match', 'Try fewer filters.'];
  $('#none').innerHTML = list.length ? '' : `<div class="empty"><h2>${none[0]}</h2><p>${none[1]}</p><button class="btn" id="clear">Clear filters</button></div>`;
}

// ---------- Screen: song ----------

const DOCK_PATH = (o) => `M-9 ${30 + o}C-9 ${12 + o} 8 ${o} 34 ${o}H242C292 ${o} 282 ${18 + o} 326 ${18 + o}H352C384 ${18 + o} 399 ${30 + o} 399 ${52 + o}V250H-9Z`;
const guard = `<svg class="guard" viewBox="0 0 390 200" preserveAspectRatio="none" aria-hidden="true"><path d="${DOCK_PATH(0)}" fill="var(--ply)"/><path d="${DOCK_PATH(3)}" fill="#F6FCF8"/><path d="${DOCK_PATH(6)}" fill="var(--now)"/></svg>`;

let cur = null; // the open song
const mic = new Mic();

function songScreen(id) {
  const entry = allSongs().find((s) => s.id === id);
  if (!entry) { location.replace('#songs'); return; }
  cur = { entry, place: 0, mode: 'idle', lost: false, paused: false };
  app.innerHTML = '<div id="top"></div><div id="strip"></div><main class="scroll sheet" id="paper" tabindex="-1"></main><div class="dock" id="dock"></div>';
  const paper = $('#paper');
  drawSong();
  paper.addEventListener('click', (e) => {
    const ch = e.target.closest('[data-i]');
    if (ch) goTo(+ch.dataset.i, true);
    if (e.target.closest('#words')) location.hash = `#words/${id}`;
  });
  for (const ev of ['touchmove', 'wheel']) paper.addEventListener(ev, () => { if (cur?.mode !== 'idle' && !cur.paused) { cur.paused = true; hint(); } }, { passive: true });
  $('#strip').addEventListener('click', (e) => {
    const c = e.target.closest('[data-shape]');
    if (c) shapeSheet(c.dataset.shape);
    if (e.target.closest('#choose')) chooseSheet();
  });
  $('#top').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'fav') toggleFav(id, b);
    if (b.id === 'set') settings();
    if (b.id === 'strum') { prefs(id).strums = !prefs(id).strums; save(); drawSong(true); }
    if (b.id === 'stop') stop();
    if (b.dataset.speed) setSpeed(+b.dataset.speed);
  });
  $('#dock').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'follow') startFollow();
    if (b.id === 'auto') startAuto();
    if (b.id === 'next' && cur.place < cur.events.length - 1) goTo(cur.place + 1, true);
    if (b.id === 'hint') { cur.paused = false; hint(); place(); }
  });
}

const strumText = (v) => prefs(v.id).strum ?? v.meta.strum ?? '';

function drawSong(keep = false) {
  const v = view(cur.entry, store.lib.inst);
  const p = prefs(v.id);
  const paper = $('#paper');
  const top = paper.scrollTop;
  cur.v = v;
  cur.events = S.timeline(v.song).map((e) => ({ ...e, name: v.show(e.name) }));
  const pattern = S.parseStrum(strumText(v), v.meta.time);
  const strums = !!p.strums;
  const at = new Map(cur.events.map((e, i) => [`${e.line}.${e.part}`, i]));
  const chordButton = (i) => {
    const e = cur.events[i];
    if (!strums) return `<button class="ch" data-i="${i}">${esc(e.name)}</button>`;
    const { slots, times } = S.strumsFor(e, pattern);
    const marks = slots.map((s, k) => (s === '-' ? '<i class="rest"></i>' : `<i class="st ${s === 'D' ? 'down' : 'up'}" data-k="${k}"><span>${esc(e.name)}</span></i>`)).join('');
    const words = slots.filter((s) => s !== '-').map((s) => (s === 'D' ? 'down' : 'up')).join(' ');
    return `<button class="ch strums" data-i="${i}" aria-label="${esc(e.name)}, strum ${words}${times > 1 ? `, ${times} times` : ''}">${marks}${times > 1 ? `<b class="times">x${times}</b>` : ''}</button>`;
  };
  const html = v.song.lines.map((l, li) => {
    if (l.type === 'section') return `<h2 data-l="${li}">${esc(l.text)}</h2>`;
    if (l.type === 'note') return `<p class="note">${esc(l.text)}</p>`;
    if (l.type === 'tab') return `<pre class="tab">${esc(l.text)}</pre>`;
    if (l.type === 'gap') return '<div class="gap"></div>';
    // Split into words, so wrapping never separates a chord from its syllable.
    const words = [[]];
    l.parts.forEach((part, pi) => {
      const i = at.get(`${li}.${pi}`);
      const bits = part.text.split(/(?<=\s)(?=\S)/);
      bits.forEach((bit, k) => {
        words.at(-1).push({ i: k ? undefined : i, text: bit });
        if (/\s$/.test(bit)) words.push([]);
      });
    });
    const has = l.parts.some((part) => part.chord);
    return `<div class="line ${l.bare ? 'bare' : ''}" data-l="${li}">${words.filter((w) => w.length).map((w) => `<span class="w">${w.map((s) => `<span class="s">${s.i !== undefined ? chordButton(s.i) : has && !l.bare ? '<i class="pad"></i>' : ''}<span class="t">${esc(s.text)}</span></span>`).join('')}</span>`).join('')}</div>`;
  }).join('');
  const wordless = !v.song.lines.some((l) => l.type === 'line' && !l.bare);
  paper.innerHTML = `<div class="song ${strums ? 'with-strums' : ''}" style="--lyric:${store.size}px">
    ${wordless && !v.entry?.mine && v.meta.artist !== 'Picky' ? '<button class="btn" id="words">Add the words</button>' : ''}${html}</div>`;
  if (keep) paper.scrollTop = top;
  drawStrip();
  drawFrame();
  mark();
}

// The shapes that stay on top: everything he has not learned yet.
function drawStrip() {
  const { v } = cur;
  const known = store.known[v.inst];
  const open = v.unique.filter((n) => !known.includes(n));
  const hidden = v.unique.length - open.length;
  const strip = $('#strip');
  strip.className = open.length ? 'strip' : 'strip none';
  strip.innerHTML = `${open.map((n) => `<button data-shape="${esc(n)}"><span>${esc(n)}</span>${diagram(n, v.inst)}</button>`).join('')}<button id="choose" class="${open.length ? '' : 'wide'}">${open.length ? `Choose${hidden ? `<span>${hidden} hidden</span>` : ''}` : 'You know every chord here. Choose chords'}</button>`;
}

function drawFrame() {
  const { v, mode } = cur;
  const playing = mode === 'follow' || mode === 'auto';
  app.classList.toggle('playing', playing);
  const p = prefs(v.id);
  $('#top').innerHTML = playing
    ? `<div class="bar"><div class="now-part">${mode === 'follow' ? '<span class="light" id="light"></span>' : ''}<span id="section"></span></div>
       ${mode === 'auto' ? `<button class="btn step" data-speed="-1">Slower</button><button class="btn step" data-speed="1">Faster</button>` : ''}<button class="btn main" id="stop">Stop</button></div>`
    : `<div class="bar"><a class="icon" href="#songs" aria-label="Back to songs">${icon('back')}</a><h1 tabindex="-1" class="${(v.meta.title ?? '').length > 18 ? 'long' : ''}">${esc(v.meta.title)}</h1>
       <button class="icon" id="fav" aria-pressed="${v.fav}" aria-label="Favourite">${icon('heart')}</button><button class="icon" id="set" aria-label="Song settings">${icon('more')}</button></div>
       <div class="facts">${levelTag(v.level.level)}${v.capo ? capoTag(v.capo) : ''}<button class="chip tog" id="strum" aria-pressed="${!!p.strums}">Strumming</button>
       ${v.capo ? `<p class="small">${soundsLike(v)}</p>` : ''}</div>`;
  const dock = $('#dock');
  if (!playing) {
    dock.innerHTML = `${guard}<div class="go"><button class="btn" id="auto">Auto-scroll</button><button class="btn main" id="follow" ${mode === 'asking' ? 'disabled' : ''}>${mode === 'asking' ? 'Waiting for microphone' : 'Follow me'}</button></div>`;
    if (cur.blocked) showBlocked(dock, cur.blocked);
    return;
  }
  dock.innerHTML = `<button class="hint" id="hint" hidden></button><div class="play">${guard}<div class="cur"><small>Now</small><b id="now"></b></div>
    <button class="nxt" id="next"><span><small id="next-label">Next</small><b id="nextname"></b></span><span class="pic" id="nextpic"></span></button></div>`;
}

const BLOCKED = {
  missing: ['No microphone found', 'Auto-scroll still works.'],
  unsupported: ['No microphone here', 'This browser cannot use the microphone. Open Picky in Safari or Chrome.'],
  denied: ['The microphone is blocked', 'Allow the microphone for this app in your phone or browser settings, then try again.'],
  failed: ['The microphone did not start', 'Close other apps that use it, then try again.'],
};
function showBlocked(el, code) {
  const [t, d] = BLOCKED[code] ?? BLOCKED.failed;
  el.insertAdjacentHTML('afterbegin', `<div class="notice" role="alert"><h2>${t}</h2><p>${d}</p></div>`);
}

// Which lines and chords are lit, and what the dock says.
function mark() {
  const { events, place: i, mode, v } = cur;
  const playing = mode === 'follow' || mode === 'auto';
  const e = events[i];
  $$('.ch.now,.ch.next,.ch.start', app).forEach((c) => c.classList.remove('now', 'next', 'start'));
  $$('.hit', app).forEach((c) => c.classList.remove('hit'));
  $$('.line', app).forEach((l) => {
    l.classList.toggle('past', playing && !!e && +l.dataset.l < e.line);
    l.classList.toggle('here', playing && !!e && +l.dataset.l === e.line);
  });
  if (!e) return;
  const now = $(`[data-i="${i}"]`, app);
  if (!playing) { if (i) now?.classList.add('start'); return; }
  now?.classList.add('now');
  const n = events[i + 1];
  if (n) $(`[data-i="${i + 1}"]`, app)?.classList.add('next');
  const section = v.song.lines.slice(0, e.line + 1).findLast((l) => l.type === 'section');
  $('#section').textContent = section?.text ?? v.meta.title;
  const nowEl = $('#now');
  const nextEl = $('#nextname');
  nowEl.textContent = e.name;
  fit(nowEl, 32, 74);
  $('#next').disabled = !n;
  $('#next-label').textContent = n ? 'Next' : 'Last chord';
  nextEl.textContent = n ? n.name : '';
  $('#nextpic').innerHTML = n ? diagram(n.name, v.inst) : '';
  if (n) fit(nextEl, 60, nextEl.parentElement.clientWidth);
}

// Moves whole lines. On the last chord of a line the next one comes up.
function place(jump = false) {
  if (!cur || cur.paused) return;
  const { events, place: i } = cur;
  const e = events[i];
  if (!e) return;
  const n = events[i + 1];
  const many = events[i - 1]?.line === e.line;
  const line = n && n.line !== e.line && many ? n.line : e.line;
  const el = $(`.line[data-l="${line}"]`, app);
  const paper = $('#paper');
  if (!el) return;
  // With long strumming lines, aim for the chord itself.
  const row = line === e.line ? $(`[data-i="${i}"]`, app) ?? el : el;
  const box = row.getBoundingClientRect().top - paper.getBoundingClientRect().top + paper.scrollTop;
  const target = Math.max(0, box - paper.clientHeight * 0.2);
  if (Math.abs(target - paper.scrollTop) < 24 && !jump) return;
  paper.scrollTo({ top: target, behavior: calm.matches ? 'auto' : 'smooth' });
}

function goTo(i, byHand = false) {
  cur.place = clamp(i, 0, cur.events.length - 1);
  if (byHand) {
    cur.lost = false;
    cur.paused = false;
    cur.off = 0;
    cur.beat = 0;
    if (cur.follower) {
      rejoin(cur);
    }
    if (cur.mode !== 'idle') hint();
  }
  mark();
  if (cur.mode !== 'idle') place();
}

function hint() {
  const h = $('#hint');
  if (!h) return;
  app.classList.toggle('lost', cur.lost);
  h.hidden = !cur.lost && !cur.paused;
  h.textContent = cur.paused ? 'Back to my place' : 'Tap where you are';
}

const bpm = () => clamp(parseFloat(cur.v.meta.tempo) || 90, 30, 260);

function begin(mode) {
  cur.mode = mode;
  cur.blocked = null;
  cur.lost = cur.paused = false;
  prefs(cur.v.id).played = Date.now();
  save();
  stayAwake(true);
  drawFrame();
  mark();
  place(true);
}

function stop(message) {
  if (!cur) return;
  clearInterval(cur.timer);
  cancelAnimationFrame(cur.raf);
  mic.stop();
  mic.onended = null;
  stayAwake(false);
  cur.follower = null;
  cur.lost = cur.paused = false;
  app.classList.remove('lost', 'playing');
  if (cur.place >= cur.events.length - 1) cur.place = 0;
  cur.mode = 'idle';
  if (message) cur.blocked = message;
  if ($('#paper')) { drawFrame(); mark(); }
}

// Puts the follower on the group that holds the current place.
function rejoin(song) {
  song.follower.jump(song.groups.findLastIndex((g) => g.first <= song.place));
  song.heard = 0;
  song.from = song.place;
}

async function startFollow() {
  const song = cur;
  if (!song.events.length || song.mode !== 'idle') return;
  song.mode = 'asking';
  song.blocked = null;
  const started = mic.start(); // before any await, for iPhone
  drawFrame();
  try { await started; } catch (err) {
    if (cur !== song) return;
    song.mode = 'idle';
    song.blocked = err.code ?? 'failed';
    drawFrame();
    mark();
    return;
  }
  if (cur !== song || document.hidden) { mic.stop(); if (cur === song) stop(); return; }
  // One entry for everything the ear hears as the same chord in a row, so
  // D Dsus4 D, and two bars of G after each other, are followed as one.
  const heard = (g) => {
    const main = g.find((e) => !/sus|add/.test(e.name)) ?? g[0];
    const c = M.parseChord(M.transposeChord(main.name, song.v.capo));
    return { pcs: M.chordPcs(c), root: c.root, id: M.chordPcs(c).sort((x, y) => x - y).join() };
  };
  song.groups = [];
  song.events.forEach((e, i) => {
    const last = song.groups.at(-1);
    if (last?.group === e.group) { last.events.push(e); return; }
    song.groups.push({ group: e.group, first: i, events: [e] });
  });
  song.groups = song.groups.reduce((list, g) => {
    const h = heard(g.events);
    const last = list.at(-1);
    if (last?.id === h.id) last.events.push(...g.events);
    else list.push({ ...g, ...h });
    return list;
  }, []);
  for (const g of song.groups) g.beats = g.events.reduce((x, e) => x + e.beats, 0);
  const beat = 60 / bpm();
  song.tempos = [beat];
  song.follower = new Follower({
    secondsPerChord: clamp((song.groups.reduce((x, g) => x + g.beats, 0) / song.groups.length) * beat, 0.6, 8),
    chords: song.groups,
  });
  mic.onended = () => { if (cur === song) stop(); };
  song.off = 0;
  begin('follow');
  rejoin(song);
  let last = performance.now() / 1000;
  song.timer = setInterval(() => {
    const now = performance.now() / 1000;
    const dt = Math.min(0.3, now - last);
    last = now;
    const buf = mic.read(8192);
    const r = song.follower.push({ chroma: chroma(buf, mic.sampleRate), level: rms(buf), time: now });
    $('#light')?.classList.toggle('on', r.hearing && !song.lost);
    if (r.hearing) song.heard += dt;
    if (r.moved) {
      const g = song.groups[r.index];
      const done = song.groups[r.index - 1];
      // A chord heard from start to finish teaches us his tempo.
      if (song.from === done.first && song.heard > 0.5) {
        const each = song.heard / done.beats;
        if (each > beat * 0.6 && each < beat * 3) song.tempos = [...song.tempos, each].slice(-5);
      }
      song.heard = 0;
      song.from = g.first;
      song.off = 0;
      if (song.lost) { song.lost = false; hint(); }
      goTo(song.from);
      return;
    }
    // Inside a group the ear cannot tell, so the beat takes over.
    const g = song.groups[r.index];
    if (r.hearing && g) {
      const pace = [...song.tempos].sort((x, y) => x - y)[song.tempos.length >> 1];
      const end = g.first + g.events.length - 1;
      let i = song.from;
      let left = song.heard / pace;
      while (i < end && left >= song.events[i].beats) left -= song.events[i++].beats;
      if (i > song.place) goTo(i);
    }
    if (r.hearing && r.confidence < 0.3) song.off += dt;
    else if (r.confidence > 0.45) song.off = 0;
    const lost = song.off > 8;
    if (lost !== song.lost) { song.lost = lost; hint(); if (lost) say('Tap where you are'); }
  }, 66);
}

function startAuto() {
  const song = cur;
  if (!song.events.length) return;
  song.beat = 0;
  begin('auto');
  let last = performance.now();
  const tick = (t) => {
    if (cur !== song || song.mode !== 'auto') return;
    const dt = clamp((t - last) / 1000, 0, 0.2);
    last = t;
    const e = song.events[song.place];
    if (!song.paused) {
      song.beat += (dt * bpm() * (prefs(song.v.id).speed ?? 1)) / 60;
      const k = Math.floor(song.beat * 2);
      if (k !== song.k || song.kp !== song.place) {
        song.k = k;
        song.kp = song.place;
        const marks = $$(`[data-i="${song.place}"] i`, app);
        $$('.hit', app).forEach((x) => x.classList.remove('hit'));
        if (marks.length) marks[k % marks.length]?.classList.add('hit');
      }
      if (song.beat >= e.beats) {
        if (song.place >= song.events.length - 1) { stop(); return; }
        const over = song.beat - e.beats;
        goTo(song.place + 1);
        song.beat = over;
      }
    }
    song.raf = requestAnimationFrame(tick);
  };
  song.raf = requestAnimationFrame(tick);
}

function setSpeed(d) {
  const p = prefs(cur.v.id);
  p.speed = clamp(Math.round(((p.speed ?? 1) + d * 0.1) * 10) / 10, 0.3, 2);
  save();
  const t = `${Math.round(p.speed * 100)}% speed`;
  $('#section').textContent = t;
  say(t);
}

// ---------- Song sheets ----------

function shapeSheet(name) {
  const { v } = cur;
  const known = store.known[v.inst].includes(name);
  openSheet(`<div class="big-shape">${diagram(name, v.inst)}<button class="btn main" id="know">${known ? 'Show it on top again' : 'I know this one, hide it'}</button><p class="small">${known ? 'It is hidden in every song.' : 'It leaves the top row in every song. Bring it back with Choose.'}</p></div>`, esc(name));
  $('#know').onclick = () => { setKnown(name, !known); sheet.close(); };
}
function setKnown(name, on) {
  const list = store.known[cur.v.inst];
  store.known[cur.v.inst] = on ? [...new Set([...list, name])] : list.filter((n) => n !== name);
  save();
  drawStrip();
}
function chooseSheet() {
  const { v } = cur;
  openSheet(`<p class="small">Keep the chords you are still learning on top. Your choice counts for every song.</p><div class="choose">${v.unique.map((n) => `<button data-n="${esc(n)}" aria-pressed="${!store.known[v.inst].includes(n)}">${diagram(n, v.inst)}<span>${esc(n)}</span><small></small></button>`).join('')}</div>`, 'Chords on top');
  $('.choose').onclick = (e) => {
    const b = e.target.closest('[data-n]');
    if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    setKnown(b.dataset.n, !on);
  };
}

const PATTERNS = [['D - D - D - D -', 'All down'], ['D - D U D - D U', 'Down, down up'], ['D - D U - U D U', 'Campfire'], ['D U D U D U D U', 'Down up, non stop']];
const PATTERNS3 = [['D - D - D -', 'All down'], ['D - D U D U', 'Waltz'], ['D U D U D U', 'Down up, non stop']];

function settings() {
  const { v } = cur;
  const p = prefs(v.id);
  const pattern = S.parseStrum(strumText(v), v.meta.time);
  const list = pattern.length === 6 ? PATTERNS3 : PATTERNS;
  const now = pattern.join(' ');
  const total = v.steps + v.capo;
  const best = M.easiestCapo(v.names.map((n) => M.transposeChord(n, v.capo)), v.inst);
  const step = (k, value, lo, hi, text) => `<div class="stepper"><button data-step="${k}" data-d="-1" aria-label="${text} down" ${value <= lo ? 'disabled' : ''}>-</button><output>${k === 'steps' && value > 0 ? '+' : ''}${value}</output><button data-step="${k}" data-d="1" aria-label="${text} up" ${value >= hi ? 'disabled' : ''}>+</button></div>`;
  const keep = sheet.scrollTop;
  openSheet(`
    <div class="set"><div>Play it on</div>${seg('pi', [['guitar', 'Guitar'], ['ukulele', 'Ukulele']], v.inst, 'Instrument')}</div>
    <div class="set"><div>Show strumming<p class="small">Arrows show each strum, down or up</p></div><button class="chip tog" id="s-on" aria-pressed="${!!p.strums}">${p.strums ? 'On' : 'Off'}</button></div>
    <div class="set col"><div>Strumming pattern<p class="small">Tap a strum: down, up or rest</p></div><div class="slots">${pattern.map((s, i) => `<button data-slot="${i}" aria-label="Strum ${i + 1}: ${{ D: 'down', U: 'up', '-': 'rest' }[s]}"><i class="${{ D: 'st down', U: 'st up', '-': 'rest' }[s]}"></i><small>${i % 2 ? '&amp;' : i / 2 + 1}</small></button>`).join('')}</div>
      <select class="chip" id="pat" aria-label="Pattern">${list.some(([x]) => x === now) ? '' : '<option selected>Own pattern</option>'}${list.map(([x, t]) => `<option value="${x}" ${x === now ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${v.inst === 'guitar' || v.baseCapo ? `<div class="set"><div>Capo<p class="small">${v.capo ? soundsLike(v) : 'No capo'}</p></div>${step('capo', v.capo, 0, 9, 'Capo')}</div>` : ''}
    <div class="set"><div>Change key<p class="small">${v.steps || v.capo !== v.baseCapo ? '<button class="link" id="orig">Back to original</button>' : 'Original key'}</p></div>${step('steps', v.steps, -11, 11, 'Key')}</div>
    ${v.inst === 'guitar' ? `<div class="set"><div>Make it easier<p class="small">${best === v.capo ? 'Already the easiest' : `${best ? `Capo ${best}` : 'No capo'}, same key, simpler shapes`}</p></div><button class="btn" id="easy" ${best === v.capo ? 'disabled' : ''}>Do it</button></div>` : ''}
    <div class="set"><div>Text size</div>${step('size', store.size, 18, 34, 'Text size')}</div>
    <div class="set"><div>Words<p class="small">Paste a version with lyrics, or change this one</p></div><a class="btn" href="#words/${esc(v.id)}">Edit</a></div>
    ${v.mine ? `<div class="set"><div>${shipped.some((s) => s.id === v.id) ? 'Your version' : 'This song'}</div><button class="btn danger" id="del">Delete</button></div>` : ''}`, 'Song settings');
  sheet.scrollTop = keep;
  const redo = () => { save(); drawSong(true); settings(); };
  $('.panel').onclick = (e) => {
    const b = e.target.closest('button,a');
    if (!b) return;
    if (b.dataset.pi) { p.inst = b.dataset.pi; redo(); }
    if (b.id === 's-on') { p.strums = !p.strums; redo(); }
    if (b.dataset.slot) { pattern[b.dataset.slot] = { D: 'U', U: '-', '-': 'D' }[pattern[b.dataset.slot]]; p.strum = pattern.join(' '); p.strums = true; redo(); $(`[data-slot="${b.dataset.slot}"]`)?.focus(); }
    if (b.dataset.step) {
      const d = +b.dataset.d;
      if (b.dataset.step === 'size') store.size += d * 2;
      if (b.dataset.step === 'capo') p.capo = v.capo + d;
      if (b.dataset.step === 'steps') p.steps = v.steps + d;
      const q = `[data-step="${b.dataset.step}"][data-d="${d}"]`;
      redo();
      $(q)?.focus();
    }
    if (b.id === 'orig') { delete p.steps; delete p.capo; redo(); }
    if (b.id === 'easy') { p.capo = best; p.steps = total - best; redo(); }
    if (b.tagName === 'A') sheet.close();
    if (b.id === 'del') {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete from this phone?'; return; }
      store.mine = store.mine.filter((s) => s.id !== v.id);
      save();
      sheet.close();
      location.hash = '#songs';
    }
  };
  $('#pat').onchange = (e) => { p.strum = e.target.value; p.strums = true; redo(); };
}

// ---------- Screen: add song ----------

function addScreen(id) {
  const entry = id && allSongs().find((s) => s.id === id);
  const old = entry ? load(entry) : null;
  const m = old?.meta ?? {};
  const body = old ? entry.source.split('\n').filter((l) => !/^\{(title|artist|instrument|key|capo|level|tempo|time|strum)\s*:/i.test(l)).join('\n').trim() : '';
  let inst = m.instrument ?? (store.lib.inst === 'all' ? 'guitar' : store.lib.inst);
  app.innerHTML = `<header class="bar"><a class="icon" href="${id ? `#song/${esc(id)}` : '#songs'}" aria-label="Back">${icon('back')}</a><h1 tabindex="-1">${id ? 'Edit song' : 'Add song'}</h1></header>
  <main class="scroll"><form class="form" novalidate>
    ${id && !entry.mine ? '<p>Paste your version with the words. Picky keeps the strumming and timing it already knows. It stays on this phone.</p>' : ''}
    <button type="button" class="btn" id="paste">Paste chord sheet</button>
    <label>Chords and words<textarea class="field" id="text" spellcheck="false" autocapitalize="off" autocomplete="off">${esc(body)}</textarea></label>
    <p class="small" id="found" role="status"></p>
    <label>Title<input class="field" id="title" value="${esc(m.title)}"></label>
    <label>Artist<input class="field" id="artist" value="${esc(m.artist)}"></label>
    ${seg('ai', [['guitar', 'Guitar'], ['ukulele', 'Ukulele'], ['both', 'Both']], inst, 'Instrument')}
    <div class="pair"><label>Beats per minute<input class="field" id="tempo" inputmode="numeric" placeholder="90" value="${esc(m.tempo)}"></label>
    <label>Capo<select class="field" id="capo">${Array.from({ length: 10 }, (_, i) => `<option value="${i}" ${i === (+m.capo || 0) ? 'selected' : ''}>${i || 'None'}</option>`).join('')}</select></label></div>
    <p class="err" id="err" role="alert"></p>
    <button class="btn main">Save song</button>
    ${id ? '' : `<section class="backup"><h2>Backup</h2><p class="small">Pasted songs, favourites and learned chords live on this phone only. ${store.mine.length} pasted song${store.mine.length === 1 ? '' : 's'}.</p><div><button type="button" class="btn" id="export">Save a backup</button><label class="btn" tabindex="0">Restore<input type="file" id="import" accept=".json,application/json" hidden></label></div><p class="small" id="backup-msg" role="status"></p></section>`}
  </form></main>`;
  const text = $('#text');
  let touchedCapo = false;
  const check = () => {
    const r = S.importSheet(text.value);
    const names = [...new Set(S.chordNames(S.parseSong(r.body)))];
    $('#found').textContent = names.length ? `Found ${names.length} chord${names.length === 1 ? '' : 's'}: ${names.slice(0, 9).join(' ')}${names.length > 9 ? ' and more' : ''}` : text.value.trim() ? 'No chords found yet.' : 'Chords above the words, or in [G] brackets.';
    if (r.meta.capo && !touchedCapo) $('#capo').value = clamp(+r.meta.capo, 0, 9);
    for (const k of ['title', 'artist', 'tempo']) if (r.meta[k] && !$(`#${k}`).value) $(`#${k}`).value = r.meta[k];
    return { r, names };
  };
  check();
  text.addEventListener('input', check);
  $('#capo').addEventListener('change', () => { touchedCapo = true; });
  $('#paste').onclick = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t.trim()) throw new Error('empty');
      text.value = t;
      check();
    } catch { text.focus(); $('#found').textContent = 'Press and hold in the box to paste.'; }
  };
  $('.form').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ai]');
    if (!b) return;
    inst = b.dataset.ai;
    $$('[data-ai]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  });
  $('.form').addEventListener('submit', (e) => {
    e.preventDefault();
    const { r, names } = check();
    const title = $('#title').value.trim();
    const err = $('#err');
    if (!names.length) { err.textContent = 'No chords found. Put chords above the words, or in [G] brackets.'; text.focus(); return; }
    if (!title) { err.textContent = 'Add a title.'; $('#title').focus(); return; }
    const timed = old ? S.copyTiming(r.body, old.song) : r.body;
    const source = S.toChordPro({ title, artist: $('#artist').value.trim(), instrument: inst, capo: +$('#capo').value || '', key: r.meta.key ?? m.key, tempo: $('#tempo').value.trim(), time: r.meta.time ?? m.time, strum: r.meta.strum ?? m.strum, level: m.level, body: timed });
    const slug = title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'song';
    const newId = id ?? `my-${slug}-${Date.now().toString(36)}`;
    const before = store.mine;
    store.mine = [...store.mine.filter((s) => s.id !== newId), { id: newId, source }];
    if (!save()) { store.mine = before; err.textContent = 'Phone full. Song not saved.'; return; }
    navigator.storage?.persist?.().catch?.(() => {});
    location.replace(`#song/${newId}`);
  });
  if (id) return;
  $('#export').onclick = async () => {
    const file = new File([JSON.stringify({ app: 'picky', ...store })], 'picky-backup.json', { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
    } catch (err) { if (err.name === 'AbortError') return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('#import').onchange = async (e) => {
    const msg = $('#backup-msg');
    try {
      const d = JSON.parse(await e.target.files[0].text());
      const songs = d.app === 'picky' && Array.isArray(d.mine) ? d.mine.filter((s) => typeof s?.id === 'string' && /^[a-z0-9-]+$/.test(s.id) && typeof s.source === 'string') : null;
      if (!songs) throw new Error('format');
      const ids = new Set(songs.map((s) => s.id));
      store.mine = [...store.mine.filter((s) => !ids.has(s.id)), ...songs.map(({ id: i, source }) => ({ id: i, source }))];
      for (const k of ['guitar', 'ukulele']) store.known[k] = [...new Set([...store.known[k], ...(d.known?.[k] ?? []).filter((n) => typeof n === 'string' && M.parseChord(n))])];
      for (const [i, p] of Object.entries(d.prefs ?? {})) if (p?.fav) prefs(i).fav = true;
      msg.textContent = save() ? `Restored ${songs.length} song${songs.length === 1 ? '' : 's'}.` : 'Phone full. Nothing saved.';
    } catch { msg.textContent = 'That is not a Picky backup.'; }
  };
}

// ---------- Screen: tuner ----------

const TUNING = {
  guitar: [[40, 'E'], [45, 'A'], [50, 'D'], [55, 'G'], [59, 'B'], [64, 'E']],
  ukulele: [[67, 'G'], [60, 'C'], [64, 'E'], [69, 'A']],
};
const PICK = 'M30 3C44 3 55 6 57 12C60 21 51 39 43 51C38 59 34 64 30 64C26 64 22 59 17 51C9 39 0 21 3 12C5 6 16 3 30 3Z';
let tune = null;

function tunerScreen() {
  const T = store.tuner;
  const strings = TUNING[T.inst].map(([m, n], i) => [T.inst === 'ukulele' && !i && T.low ? m - 12 : m, n]);
  tune?.halt();
  app.innerHTML = `<header class="bar"><a class="icon" href="#songs" aria-label="Back to songs">${icon('back')}</a><h1 tabindex="-1">Tuner</h1></header>
  <main class="tuner"><div class="pick">${seg('ti', [['guitar', 'Guitar'], ['ukulele', 'Ukulele']], T.inst, 'Instrument')}${T.inst === 'ukulele' ? seg('low', [['0', 'High G'], ['1', 'Low G']], T.low ? '1' : '0', 'G string') : ''}</div>
    <div class="read"><b id="note" hidden></b><div><p id="word">Take the capo off first</p><p class="small" id="tip">Then play one string at a time.</p></div></div>
    <svg class="strings" viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden="true" fill="none"></svg>
    <div class="pegs">${strings.map(([, n], i) => `<button data-s="${i}" aria-pressed="false" aria-label="String ${strings.length - i}, ${n}"><svg viewBox="0 0 60 68" aria-hidden="true"><path d="${PICK}"/></svg>${n}</button>`).join('')}</div>
    <div class="foot"><button class="btn" id="listen">Start tuner</button></div></main>`;
  const st = { on: false, lock: null, sel: null, done: new Set(), cents: null, recent: [], good: 0, quiet: 99, last: 0, timer: 0 };
  const widths = T.inst === 'guitar' ? [9, 7.5, 6, 4.5, 3.2, 2.2] : [4.5, 6, 5, 4];
  const n = strings.length;
  const X = (i) => (390 / n) * (i + 0.5);
  const draw = () => {
    let g = [52, 110, 163, 212, 258].map((y) => `<path d="M0 ${y}H390" stroke="var(--line)" stroke-width="4"/>`).join('');
    strings.forEach((_, i) => {
      const live = i === st.sel && st.cents !== null;
      const ok = st.done.has(i);
      if (!live) { g += `<path d="M${X(i)} 0V300" stroke="${ok ? 'var(--tuned)' : 'var(--string)'}" stroke-width="${widths[i]}"/>`; return; }
      const good = Math.abs(st.cents) <= 5;
      const push = good ? 0 : Math.sign(st.cents) * Math.min(26, 7 + Math.abs(st.cents) * 0.6);
      const bow = `C${X(i) + push * 1.33} 99 ${X(i) + push * 1.33} 201 ${X(i)} 300`;
      if (push) g += `<path d="M${X(i)} 0${bow}Z" fill="var(--now)"/><path d="M${X(i)} 6V300" stroke="var(--tuned)" stroke-width="4" stroke-dasharray="1 11" stroke-linecap="round"/>`;
      g += `<path d="M${X(i)} 0${bow}" stroke="${good ? 'var(--tuned)' : 'var(--ink)'}" stroke-width="${good ? 12 : 8}"/>`;
    });
    $('.strings').innerHTML = g;
    $$('[data-s]').forEach((b, i) => {
      b.classList.toggle('ok', st.done.has(i));
      b.classList.toggle('sel', i === st.sel);
      b.setAttribute('aria-pressed', i === st.lock);
    });
  };
  const tell = (word, tip, tick) => {
    if ($('#word').textContent !== word) { $('#word').textContent = word; $('#word').classList.toggle('tick', !!tick); }
    $('#tip').textContent = tip;
    const note = $('#note');
    note.hidden = st.sel === null;
    if (st.sel !== null) note.textContent = strings[st.sel][1];
    note.classList.toggle('tick', !!tick);
  };
  const waiting = () => tell(st.lock === null ? 'Play a string' : `Play the ${strings[st.lock][1]} string`, st.lock === null ? 'Let it ring.' : `Locked to ${strings[st.lock][1]}. Tap again to unlock.`);
  const halt = (why) => {
    clearInterval(st.timer);
    st.on = false;
    mic.stop();
    mic.onended = null;
    stayAwake(false);
    if (tune?.st !== st || !$('#listen')) return;
    $('#listen').textContent = 'Start tuner';
    st.sel = st.cents = null;
    if (why) tell(...(BLOCKED[why] ?? BLOCKED.failed).map((t) => t.replace('Auto-scroll still works.', 'Connect one, then try again.')));
    else tell('Take the capo off first', 'Then play one string at a time.');
    if (why) $('#listen').textContent = 'Try again';
    draw();
  };
  tune = { st, halt };
  const listen = async () => {
    const started = mic.start();
    $('#listen').textContent = 'Waiting for microphone';
    $('#listen').disabled = true;
    let bad = null;
    try { await started; } catch (err) { bad = err.code ?? 'failed'; }
    if (tune?.st !== st || !$('#listen')) { if (!bad) mic.stop(); return; }
    $('#listen').disabled = false;
    if (bad) { halt(bad); return; }
    mic.onended = () => halt();
    st.on = true;
    stayAwake(true);
    $('#listen').textContent = 'Stop tuner';
    waiting();
    st.last = performance.now();
    st.timer = setInterval(() => {
      const t = performance.now();
      const dt = (t - st.last) / 1000;
      st.last = t;
      const buf = mic.read(8192);
      const p = rms(buf.subarray(4096)) > 0.0015 ? detectPitch(buf, mic.sampleRate, { min: 55, max: 700 }) : null;
      if (!p || p.clarity < 0.85) {
        st.quiet += dt;
        if (st.quiet > 2.5 && st.cents !== null) { st.sel = st.lock; st.cents = null; st.recent = []; st.good = 0; waiting(); draw(); }
        return;
      }
      st.quiet = 0;
      const midi = 69 + 12 * Math.log2(p.freq / 440);
      let i = st.lock;
      if (i === null) i = strings.reduce((a, s, k) => (Math.abs(s[0] - midi) < Math.abs(strings[a][0] - midi) ? k : a), 0);
      const c = (midi - strings[i][0]) * 100;
      if (i !== st.sel) { st.sel = i; st.recent = []; st.good = 0; }
      st.recent = [...st.recent, c].slice(-5);
      if (st.recent.length < 3) return;
      st.cents = [...st.recent].sort((a, b) => a - b)[st.recent.length >> 1];
      const off = Math.round(Math.abs(st.cents));
      st.good = off <= 5 ? st.good + dt : 0;
      if (st.good >= 1) st.done.add(i);
      if (off > 12) st.done.delete(i);
      if (off <= 5) tell(st.good >= 1 ? 'In tune' : 'Nearly, hold it', st.done.size === n ? 'All strings done. Go play.' : 'Then play the next string.', true);
      else if (off > 170) tell(st.cents < 0 ? 'Far too low' : 'Far too high', 'Check which string you are turning.');
      else if (st.cents < 0) tell('Too low, tighten', `${off} cents to go`);
      else tell('Too high, loosen', 'Go just below, then tighten up.');
      draw();
    }, 66);
  };
  $('#listen').onclick = () => (st.on ? halt() : listen());
  $('.pegs').onclick = (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    const i = +b.dataset.s;
    st.lock = st.lock === i ? null : i;
    st.sel = st.lock;
    st.cents = null;
    st.recent = [];
    if (st.on || st.lock !== null) waiting();
    draw();
  };
  $('.pick').onclick = (e) => {
    const a = e.target.closest('[data-ti]');
    const b = e.target.closest('[data-low]');
    if (a) T.inst = a.dataset.ti;
    if (b) T.low = b.dataset.low === '1';
    if (a || b) { save(); tunerScreen(); }
  };
  draw();
}

// ---------- Start ----------

function route(first) {
  if (cur) stop();
  cur = null;
  tune?.halt();
  tune = null;
  if (sheet.open) sheet.close();
  app.className = '';
  const [name, id] = location.hash.slice(1).split('/');
  if (name === 'song') songScreen(id);
  else if (name === 'tuner') tunerScreen();
  else if (name === 'add') addScreen();
  else if (name === 'words') (allSongs().some((s) => s.id === id) ? addScreen(id) : location.replace('#songs'));
  else songsScreen();
  if (first !== true) $('h1', app)?.focus({ preventScroll: true });
}
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (cur && cur.mode !== 'idle' && cur.mode !== 'asking') stop();
  if (tune?.st.on) tune.halt();
});

try {
  shipped = (await (await fetch('songs/index.json')).json()).songs;
} catch { shipped = []; }
route(true);
if ('serviceWorker' in navigator && !/[?&]nosw/.test(location.search)) navigator.serviceWorker.register('sw.js').catch(() => {});
