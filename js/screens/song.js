// One song: reading it, and playing along.
import { $, $$, app, esc, onTap, clamp, say, stayAwake, reducedMotion } from '../ui/dom.js';
import { store, save, prefs, toggleFavourite, setKnown } from '../store.js';
import { findSong, view, soundsLike, isYourVersion, isShipped } from '../songs.js';
import { takeNote, shareSong } from '../share.js';
import { timeline, parseStrum, parsePick, mixes } from '../chordpro.js';
import { Player } from '../player.js';
import { sheetMusic } from '../ui/sheet-music.js';
import { waveDock } from '../ui/art.js';
import { button, iconButton, segmented, favouriteButton, levelTag, capoTag, topBar, notice, flash, versionTag, micHelp, sheet, chordTile, chordDiagram, chordCard, coverArt } from '../ui/components.js';
import { songSettings } from './song-settings.js';
import { chordPanel } from '../ui/chord-panel.js';
import { coverOf, coverHidden, findCover } from '../covers.js';

const FAST = 130; // beats per minute; faster songs start slow

export function songScreen(id) {
  const p = prefs(id);
  let v; // the song as it is played now
  let player;
  let blocked = null; // why the microphone did not start
  // A note from the screen before: new words saved, or a version replaced (old source kept for Undo until he leaves).
  let note = takeNote(id);

  app.innerHTML = `<div class="screen"><div id="top"></div><div id="strip"></div><main class="scroll paper" id="paper" tabindex="-1"></main><div class="dock" id="dock"></div></div>`;
  const paper = $('#paper');
  const tempo = () => clamp(parseFloat(v.meta.tempo) || 90, 30, 260);
  const speed = () => p.speed ?? (tempo() > FAST ? 0.6 : 1);
  const pattern = () => parseStrum(p.strum ?? v.meta.strum, v.meta.time);
  // A picking pattern is written for the song's own instrument.
  const ownPick = (text) => (v.inst === (v.meta.instrument === 'ukulele' ? 'ukulele' : v.inst) ? text : null);
  // A strummed song has no picking of its own: show the strum as whole chords,
  // a down stroke on every string of the chord, an up stroke on the top three.
  const strumAsChords = () => {
    const all = v.inst === 'ukulele' ? '1+2+3+4' : '1+2+3+4+5+6';
    return pattern().map((s) => (s === 'D' ? all : s === 'U' ? '1+2+3' : '-')).join(' ');
  };
  const picking = () => parsePick(p.pick?.[v.inst] ?? ownPick(v.meta.pick) ?? strumAsChords(), v.meta.time, v.inst);
  // How the music is shown: chords above words, strumming or picking in bars,
  // or mixed: each part as the song says.
  const mixed = () => mixes(v.song);
  const shown = () => { const s = p.show ?? (p.strums ? 'strum' : mixed() ? 'mix' : v.meta.view ?? 'chords'); return s === 'mix' && !mixed() ? 'chords' : s; };
  const views = () => [['chords', 'Chords'], ['strum', 'Strum'], ['pick', 'Pick'], ...(mixed() ? [['mix', 'Mixed']] : [])];
  const part = (st) => {
    const kind = st.view ?? v.meta.view ?? 'strum';
    if (kind === 'pick') return { kind, pattern: parsePick(ownPick(st.pick) ?? p.pick?.[v.inst] ?? ownPick(v.meta.pick), v.meta.time, v.inst), inst: v.inst };
    if (kind === 'strum') return { kind, pattern: parseStrum(st.strum ?? p.strum ?? v.meta.strum, v.meta.time) };
    return null;
  };
  const play = () => (shown() === 'mix' ? part : ({ chords: null, strum: { kind: 'strum', pattern: pattern() }, pick: { kind: 'pick', pattern: picking(), inst: v.inst } })[shown()] ?? null);
  const at = (i) => $$(`[data-i="${i}"]`, paper);

  // ---------- Drawing ----------

  function draw() {
    const top = paper.scrollTop;
    const place = player?.place ?? 0;
    v = view(findSong(id));
    const events = timeline(v.song).map((e) => ({ ...e, name: e.rest ? e.name : v.show(e.name) }));
    player = new Player({ events, tempo: tempo(), capo: v.capo, speed, onMove: moved, onState: drawState, onStrum: strum });
    player.place = clamp(place, 0, Math.max(0, events.length - 1));
    const wordless = !v.mine && !v.song.lines.some((l) => l.type === 'line' && !l.bare) && v.meta.artist !== 'Picky';
    paper.innerHTML = `<div class="song" style="--lyric:${store.size}px">${wordless ? `<div class="words-row">${button('Add the words', { href: `#words/${id}`, icon: 'plus' })}${button('Find the lyrics', { icon: 'search', href: lyricsLink(v), target: '_blank', rel: 'noopener' })}</div>` : ''}${sheetMusic({ song: v.song, events, play: play() })}</div>`;
    paper.scrollTop = top;
    drawStrip();
    drawState();
  }

  // The shapes on top: at the top of the song every chord, further down only
  // the chords he has not learned yet.
  function drawStrip() {
    const known = (n) => store.known[v.inst].includes(n);
    const hidden = v.unique.filter(known).length;
    $('#strip').className = 'strip';
    $('#strip').dataset.open = v.unique.length - hidden;
    $('#strip').innerHTML = `<div class="reel">${v.unique.map((n) => `<button type="button" data-shape="${esc(n)}" class="${known(n) ? 'known' : ''}" aria-label="${esc(n)} shape">${chordCard(n, v.inst)}</button>`).join('')}</div><button type="button" id="choose">Choose${hidden ? `<small>${hidden} learned</small>` : ''}</button>`;
    fold();
  }
  // Past the top, learned chords fold away to give the song more room.
  function fold() {
    const strip = $('#strip');
    const was = strip.classList.contains('down');
    const down = app.classList.contains('playing') || paper.scrollTop > (was ? 8 : 40);
    strip.classList.toggle('down', down);
    strip.classList.toggle('none', down && strip.dataset.open === '0');
  }
  paper.addEventListener('scroll', fold, { passive: true });

  let shownMode = null;
  function drawState() {
    if (shownMode !== `${player.mode}${blocked}`) { shownMode = `${player.mode}${blocked}`; drawFrame(); }
    app.classList.toggle('playing', player.playing);
    fold();
    stayAwake(player.playing);
    $('#ear')?.classList.toggle('on', player.hearing && !player.lost);
    const hint = $('#hint');
    if (hint) {
      hint.hidden = !player.lost && !player.paused;
      hint.textContent = player.paused ? 'Back to my place' : 'Tap where you are';
      if (player.lost) say(hint.textContent);
    }
    mark();
  }

  function drawFrame() {
    const { mode, playing } = player;
    const listening = mode === 'follow' ? '<span class="ear" id="ear"></span>' : '';
    const pace = mode === 'auto' ? `${button('Slower', { 'data-speed': -1 })}<output id="speed">${percent()}</output>${button('Faster', { 'data-speed': 1 })}` : '';
    $('#top').innerHTML = playing
      ? `<div class="bar">${listening}<span class="section" id="section"></span>${pace}${button('Stop', { style: 'main', id: 'stop' })}</div>`
      : `${topBar(v.meta.title ?? 'Song', { after: favouriteButton(id, v.fav, v.meta.title) + iconButton('settings', 'Song settings', { id: 'settings' }) })}
        <div class="facts">${coverLink()}${levelTag(v.level.level)}${capoTag(v.capo)}${isYourVersion(id) ? versionTag() : ''}${segmented('show', views(), shown(), 'Show')}${v.capo ? `<p class="small">${soundsLike(v)}</p>` : ''}</div>`;
    const asking = mode === 'asking';
    $('#dock').innerHTML = playing
      ? `<button type="button" class="hint" id="hint" hidden></button>${waveDock()}<div class="dock-body play"><div class="now"><span>Now</span><div id="now"></div></div><button type="button" class="next" id="next"><span class="next-name"><span id="next-label">Next</span><span id="next-tile"></span></span><span id="next-shape"></span></button></div>`
      : `${blocked ? notice(micHelp(blocked)) : note ? noteHtml() : ''}${waveDock()}<div class="dock-body">${button('Auto-scroll', { id: 'auto', icon: 'auto' })}${button(asking ? 'Waiting for microphone' : 'Follow me', { style: 'main', id: 'follow', icon: 'follow', disabled: asking })}</div>`;
  }

  function noteHtml() {
    if (note.kind === 'replaced') return flash('Replaced your version.', button('Undo', { id: 'undo' }));
    if (note.kind === 'saved') return flash('Saved on this phone.', button('Share with your band', { id: 'band', icon: 'share' }));
    return flash(note.text);
  }
  function showNote(n) { note = n; shownMode = null; drawState(); }

  // The words: the song's own {lyrics:} page, else a web search for them (no account needed).
  function lyricsLink(v) {
    return v.meta.lyrics || `https://www.google.com/search?q=${encodeURIComponent(`${v.meta.title} ${v.meta.artist ?? ''} lyrics`.replace(/\s+/g, ' ').trim())}`;
  }

  // The cover opens the song on Apple Music.
  function coverLink() {
    const c = coverOf(id);
    if (!c) {
      if (!coverHidden(id)) findCover(v).then((found) => { if (found && !player.playing) { shownMode = null; drawState(); } });
      return '';
    }
    if (!c.url) return `<span class="cover-link">${coverArt(c)}</span>`;
    return `<a class="cover-link" href="${esc(c.url)}" target="_blank" rel="noopener" aria-label="Listen on Apple Music${c.album ? `, from ${esc(c.album)}` : ''}">${coverArt(c)}</a>`;
  }

  const percent = () => `${Math.round(speed() * 100)}%`;

  // Lights the current place in the song and fills the dock.
  function mark() {
    const { events, place, playing } = player;
    const event = events[place];
    $$('.is-now,.is-next,.is-start,.is-hit', paper).forEach((x) => x.classList.remove('is-now', 'is-next', 'is-start', 'is-hit'));
    $$('.line', paper).forEach((l) => {
      l.classList.toggle('past', playing && +l.dataset.l < event?.line);
      l.classList.toggle('here', playing && +l.dataset.l === event?.line);
    });
    if (!event) return;
    if (!playing) { if (place) at(place).forEach((x) => x.classList.add('is-start')); return; }
    at(place).forEach((x) => x.classList.add('is-now'));
    at(place + 1).forEach((x) => x.classList.add('is-next'));
    $('#section').textContent = v.song.lines.slice(0, event.line + 1).findLast((l) => l.type === 'section')?.text ?? v.meta.title;
    const next = events[player.nextChange()];
    $('#now').innerHTML = chordTile(player.mainAt(place).name, 'mid');
    $('#next').disabled = !next;
    $('#next-label').textContent = next ? 'Next' : 'Last chord';
    $('#next-tile').innerHTML = next ? chordTile(next.name, 'big') : '';
    $('#next-shape').innerHTML = next ? chordDiagram(next.name, v.inst) : '';
  }

  // Keeps the current line in view. On its last chord the next line comes up.
  function scroll(always) {
    const { events, place, paused } = player;
    const event = events[place];
    if (!event || paused) return;
    const next = events[place + 1];
    const several = events[place - 1]?.line === event.line;
    const target = next && next.line !== event.line && several ? $(`.line[data-l="${next.line}"]`, paper) : at(place)[0];
    if (!target) return;
    const y = target.getBoundingClientRect().top - paper.getBoundingClientRect().top + paper.scrollTop;
    const top = Math.max(0, y - paper.clientHeight * 0.2);
    if (always || Math.abs(top - paper.scrollTop) > 24) paper.scrollTo({ top, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }
  const moved = () => { mark(); if (player.playing) scroll(); };

  function strum(slot) {
    $$('.is-hit', paper).forEach((x) => x.classList.remove('is-hit'));
    const arrows = $$(`[data-i="${player.place}"] > i`, paper);
    arrows[slot % arrows.length]?.classList.add('is-hit');
  }

  // ---------- Playing ----------

  function start(how) {
    blocked = null;
    p.played = Date.now();
    save();
    if (how === 'auto') player.auto();
    else player.follow().catch((err) => { blocked = err.code ?? 'failed'; drawState(); });
    scroll(true);
  }

  onTap($('.screen'), {
    '[data-fav]': (b) => b.setAttribute('aria-pressed', toggleFavourite(id)),
    '#settings': () => songSettings({ id, view: () => v, pattern, picking, shown, views, redraw: () => { shownMode = null; draw(); } }),
    '[data-show]': (b) => { p.show = b.dataset.show; delete p.strums; save(); shownMode = null; draw(); },
    '#auto': () => start('auto'),
    '#follow': () => start('follow'),
    '#stop': () => player.stop(),
    '#hint': () => { if (player.paused) player.pause(false); },
    '#next': () => player.goTo(player.nextChange()),
    '[data-speed]': (b) => { p.speed = clamp(Math.round((speed() + b.dataset.speed * 0.1) * 10) / 10, 0.3, 2); save(); $('#speed').textContent = percent(); say(`${percent()} speed`); },
    '#choose': chooseChords,
    '#undo': () => {
      const old = note?.old;
      store.mine = old ? [...store.mine.filter((x) => x.id !== id), { id, source: old }] : store.mine;
      if (old && save()) { note = null; shownMode = null; draw(); }
    },
    '#band': async () => { const song = findSong(id); showNote({ kind: 'said', text: await shareSong({ id, source: song.source, title: v.meta.title, shipped: isShipped(id) }) }); },
    '[data-shape]': (b) => showShape(b.dataset.shape),
    '[data-i]': (b) => player.goTo(+b.dataset.i),
  });
  // The note goes on the next tap anywhere else.
  const away = (e) => { if (note && !e.target.closest('.flash')) { note = null; $('.flash')?.remove(); } };
  document.addEventListener('pointerdown', away, true);
  for (const type of ['touchmove', 'wheel']) paper.addEventListener(type, () => { if (player.playing) player.pause(true); }, { passive: true });
  const hide = () => { if (document.hidden && player.mode !== 'asking') player.stop(); };
  document.addEventListener('visibilitychange', hide);

  // ---------- Chords on top ----------

  function showShape(name) { chordPanel(name, v.inst, () => { shownMode = null; draw(); }); }
  function chooseChords() {
    const card = (n) => `<button type="button" data-chord="${esc(n)}" aria-pressed="${!store.known[v.inst].includes(n)}">${chordCard(n, v.inst)}<em></em></button>`;
    const panel = sheet.open('Chords on top', `<p class="small">Keep the chords you are still learning on top. Your choice counts for every song.</p><div class="choose">${v.unique.map(card).join('')}</div>`);
    onTap(panel, {
      '[data-chord]': (b) => {
        const onTop = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', onTop);
        setKnown(v.inst, b.dataset.chord, !onTop);
        drawStrip();
      },
    });
  }

  draw();
  return () => { note = null; document.removeEventListener('pointerdown', away, true); document.removeEventListener('visibilitychange', hide); player.stop(); app.replaceChildren(); };
}
