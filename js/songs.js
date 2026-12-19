import { setFixedCovers } from './covers.js';
// The song collection: files from songs/ plus songs pasted on this phone.
import * as M from './music.js';
import { parseSong, chordNames, timeline, beatsInBar } from './chordpro.js';
import { store, prefs } from './store.js';

let shipped = [];
export async function loadSongs() {
  try { shipped = (await (await fetch('songs/index.json')).json()).songs; } catch { shipped = []; }
  // Each song file names its album cover and its page on Apple Music.
  const tag = (source, key) => new RegExp(`^\\{${key}:\\s*(\\S+)\\s*\\}`, 'm').exec(source)?.[1];
  setFixedCovers(Object.fromEntries(shipped.map((x) => [x.id, { art: tag(x.source, 'cover'), url: tag(x.source, 'apple') ?? '', album: '' }]).filter(([, c]) => c.art)));
}
export const isShipped = (id) => shipped.some((s) => s.id === id);

// A pasted version replaces the shipped song with the same id.
export function allSongs() {
  const mine = new Set(store.mine.map((s) => s.id));
  return [...shipped.filter((s) => !mine.has(s.id)), ...store.mine.map((s) => ({ ...s, mine: true }))];
}
export const findSong = (id) => allSongs().find((s) => s.id === id);

const cache = new Map();
export function load(entry) {
  let p = cache.get(entry.source);
  if (!p) {
    const song = parseSong(entry.source);
    const events = timeline(song).filter((e) => !e.rest);
    const lines = new Set(events.map((e) => e.line)).size;
    const changes = new Set(events.map((e) => e.group)).size;
    const beats = beatsInBar(song.meta.time);
    const bars = events.reduce((sum, e) => sum + (e.beats ?? beats), 0) / beats;
    const styles = song.lines.filter((l) => l.type === 'style');
    const play = {
      changesPerBar: bars ? changes / bars : 1,
      tempo: parseFloat(song.meta.tempo) || 90,
      beats,
      // Picking, as the song is really played: opens in Pick, or picks some parts.
      picking: song.meta.view === 'pick' || styles.some((l) => l.key === 'view' && l.value === 'pick'),
      // Single-note or power chord riffs.
      riffs: chordNames(song).some((n) => /^[A-G][#b]?5$/.test(n)),
      meter: !!song.meta.meter,
    };
    p = { song, meta: song.meta, names: chordNames(song), play };
    cache.set(entry.source, p);
  }
  return { ...entry, ...p };
}

// A song as it is played now: instrument, capo and key applied.
// Kept per song, settings, instruments and chosen shapes, so the library
// does not work out every song again on each keystroke.
const views = new Map();
export function view(entry) {
  const p = prefs(entry.id);
  // A song for both plays on what the library shows; with both ticked, guitar.
  const plays = Array.isArray(store.lib.plays) ? store.lib.plays : [];
  const stamp = `${JSON.stringify(p)}|${plays.join()}|${M.shapesStamp()}`;
  const hit = views.get(entry.id);
  if (hit && hit.source === entry.source && hit.stamp === stamp && hit.entry.mine === entry.mine) return { ...hit.v };
  const v = work(load(entry), p, plays);
  views.set(entry.id, { source: entry.source, stamp, entry, v });
  return { ...v };
}

function work(s, p, plays) {
  const own = s.meta.instrument;
  const inst = own === 'ukulele' ? 'ukulele' : own === 'both' && plays.length === 1 ? plays[0] : 'guitar';
  const baseCapo = Math.min(9, Math.max(0, parseInt(s.meta.capo, 10) || 0));
  const capo = p.capo?.[inst] ?? baseCapo;
  const steps = p.steps?.[inst] ?? 0;
  const key = M.guessKey(s.names) ?? 'C';
  const flats = M.prefersFlats(steps ? M.transposeChord(key, steps, true) : key);
  const show = (name) => M.transposeChord(name, steps, flats);
  const names = s.names.map(show);
  const level = M.difficulty(names, { instrument: inst, ...s.play });
  const set = parseInt(s.meta.level, 10);
  if (set >= 1 && set <= 5 && !steps) level.level = set;
  return { ...s, inst, capo, baseCapo, steps, show, names, unique: [...new Set(names)], level, fav: !!p.fav, played: p.played ?? 0 };
}

export function soundsLike({ unique, capo }) {
  const shape = unique[0] ?? 'G';
  return `Play ${shape}, sounds like ${M.transposeChord(shape, capo, M.prefersFlats(M.transposeChord(shape, capo, true)))}`;
}

// Title and artist without case, accents or punctuation, so two copies of one song match.
const plain = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '');
const tagOf = (source, key) => new RegExp(`^\\{${key}:\\s*(.*?)\\s*\\}`, 'm').exec(source)?.[1];
const sameSong = (source, title, artist) => plain(tagOf(source, 'title')) === plain(title) && plain(tagOf(source, 'artist')) === plain(artist);
// The id of the song Picky ships with this title and artist, or null.
export function matchShipped(title, artist) {
  if (!plain(title)) return null;
  return shipped.find((s) => sameSong(s.source, title, artist))?.id ?? null;
}
// A shipped song he changed on this phone.
export const isYourVersion = (id) => isShipped(id) && store.mine.some((s) => s.id === id);
// Songs he pasted himself earlier with the same title and artist, apart from id.
export function olderCopies(id, title, artist) {
  if (!plain(title)) return [];
  return store.mine.filter((s) => s.id !== id && s.id.startsWith('my-') && sameSong(s.source, title, artist));
}
