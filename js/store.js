// Everything saved on this phone.
import { setChosenShapes, shapeKey } from './music.js';
const KEY = 'picky';
const DEFAULTS = {
  size: 19, // text size
  lib: { sort: 'recent' },
  tuner: { low: false },
  practice: { countIn: true, click: false }, // count-in before playing, click on every beat in Auto-scroll
};

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const strings = (x) => (Array.isArray(x) ? x.filter((n) => typeof n === 'string') : []);
const textMap = (x) => (isObject(x) ? Object.fromEntries(Object.entries(x).filter(([, v]) => typeof v === 'string')) : {});
const songs = (x) => (Array.isArray(x) ? x.filter((s) => typeof s?.id === 'string' && /^[a-z0-9-]+$/.test(s.id) && typeof s.source === 'string').map(({ id, source }) => ({ id, source })) : []);

const INSTRUMENTS = ['guitar', 'ukulele'];
// Capo and key are kept per instrument, like the picking: { guitar: 2, ukulele: 0 }.
const perInstrument = (x) => {
  if (typeof x === 'number') return { guitar: x, ukulele: x }; // older: one number for both
  return isObject(x) ? Object.fromEntries(INSTRUMENTS.filter((k) => typeof x[k] === 'number').map((k) => [k, x[k]])) : undefined;
};

// Brings data saved by an older Picky up to date.
export function migrate(saved) {
  if (!isObject(saved)) return {};
  const lib = isObject(saved.lib) ? { ...saved.lib } : {};
  const tuner = isObject(saved.tuner) ? { ...saved.tuner } : {};
  // One instrument for the whole app. It once lived in the library (one value,
  // then guitar and ukulele each ticked) and in the tuner.
  const plays = Array.isArray(lib.plays) ? lib.plays.filter((k) => INSTRUMENTS.includes(k)) : INSTRUMENTS.includes(lib.inst) ? [lib.inst] : [];
  const inst = INSTRUMENTS.includes(saved.inst) ? saved.inst : plays.length === 1 ? plays[0] : INSTRUMENTS.includes(tuner.inst) ? tuner.inst : 'guitar';
  delete lib.inst;
  delete lib.show;
  // The library keeps its own filter: guitar, ukulele or both on.
  if (plays.length) lib.plays = plays; else delete lib.plays;
  delete tuner.inst;
  const prefs = {};
  for (const [id, p] of Object.entries(isObject(saved.prefs) ? saved.prefs : {})) {
    if (!isObject(p)) continue;
    const { inst, ...rest } = p; // a per song instrument is no longer used
    for (const k of ['capo', 'steps']) { const v = perInstrument(rest[k]); if (v && Object.keys(v).length) rest[k] = v; else delete rest[k]; }
    prefs[id] = rest;
  }
  return { ...saved, inst, lib, tuner, prefs };
}

export function read() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* unreadable: start fresh */ }
  saved = migrate(saved);
  return {
    mine: songs(saved.mine), // pasted songs: { id, source }
    prefs: saved.prefs ?? {}, // per song: capo and steps per instrument, pick per instrument, show, strum, speed, fav, played
    known: { guitar: strings(saved.known?.guitar), ukulele: strings(saved.known?.ukulele) }, // learned chords
    shapes: { guitar: textMap(saved.shapes?.guitar), ukulele: textMap(saved.shapes?.ukulele) }, // how he plays a chord: { D7: '2,0,2,0' }
    inst: saved.inst ?? 'guitar', // guitar or ukulele, everywhere in the app
    size: saved.size >= 14 && saved.size <= 34 ? saved.size : DEFAULTS.size,
    lib: { ...DEFAULTS.lib, ...(isObject(saved.lib) ? saved.lib : {}) },
    tuner: { ...DEFAULTS.tuner, ...(isObject(saved.tuner) ? saved.tuner : {}) },
    // Best number of chord changes in one minute, per instrument: { guitar: { 'D>Dsus4': 24 } }.
    best: Object.fromEntries(['guitar', 'ukulele'].map((k) => [k, Object.fromEntries(Object.entries(isObject(saved.best?.[k]) ? saved.best[k] : {}).filter(([, n]) => Number.isInteger(n) && n >= 0))])),
    practice: Object.fromEntries(Object.entries(DEFAULTS.practice).map(([k, on]) => [k, typeof saved.practice?.[k] === 'boolean' ? saved.practice[k] : on])),
  };
}

export const store = read();
setChosenShapes(store.shapes);
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch { return false; }
}
// A new best for a pair of chords. Returns whether it beat the old one (and was saved).
export function setBest(inst, key, n) {
  const old = store.best[inst][key];
  if (old !== undefined && n <= old) return false;
  store.best[inst][key] = n;
  if (save()) return true;
  if (old === undefined) delete store.best[inst][key]; else store.best[inst][key] = old;
  return false;
}
// Guitar or ukulele for the library, Chords, Tuner and songs for both.
export function setInstrument(inst) {
  if (!INSTRUMENTS.includes(inst) || store.inst === inst) return;
  store.inst = inst;
  save();
}
export const prefs = (id) => (isObject(store.prefs[id]) ? store.prefs[id] : (store.prefs[id] = {}));

// Returns whether it is a favourite now; unchanged when the phone could not save it.
export function toggleFavourite(id) {
  const p = prefs(id);
  p.fav = !p.fav;
  if (!save()) p.fav = !p.fav;
  return p.fav;
}
export function setKnown(inst, name, on) {
  const rest = store.known[inst].filter((n) => n !== name);
  store.known[inst] = on ? [...rest, name] : rest;
  save();
}

// The way he plays a chord; null goes back to the usual shape.
export function setShape(inst, name, id) {
  const key = shapeKey(name);
  if (id) store.shapes[inst][key] = id; else delete store.shapes[inst][key];
  setChosenShapes(store.shapes);
  save();
}

export const backup = () => JSON.stringify({ app: 'picky', ...store });
// Adds a backup to what is here. Returns the number of songs, or throws.
export function restore(text) {
  const d = JSON.parse(text);
  if (d?.app !== 'picky' || !Array.isArray(d.mine)) throw new Error('Not a Picky backup');
  const before = JSON.stringify(store);
  const added = songs(d.mine);
  const ids = new Set(added.map((s) => s.id));
  store.mine = [...store.mine.filter((s) => !ids.has(s.id)), ...added];
  for (const inst of ['guitar', 'ukulele']) store.known[inst] = [...new Set([...store.known[inst], ...strings(d.known?.[inst])])];
  for (const inst of ['guitar', 'ukulele']) store.shapes[inst] = { ...textMap(d.shapes?.[inst]), ...store.shapes[inst] };
  setChosenShapes(store.shapes);
  for (const [id, p] of Object.entries(isObject(d.prefs) ? d.prefs : {})) if (p?.fav) prefs(id).fav = true;
  if (!save()) { Object.assign(store, JSON.parse(before)); setChosenShapes(store.shapes); throw new Error('Phone full'); }
  return added.length;
}

// Deletes one of his own songs with its settings. False when the phone could not save.
export function deleteSong(id) {
  const before = { mine: store.mine, p: store.prefs[id] };
  store.mine = store.mine.filter((s) => s.id !== id);
  delete store.prefs[id];
  if (save()) return true;
  store.mine = before.mine;
  if (before.p) store.prefs[id] = before.p;
  return false;
}
