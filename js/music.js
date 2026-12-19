// Notes, chord names, transposing, chord shapes and difficulty.

const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mod = (n) => ((n % 12) + 12) % 12;

export const noteToPc = (name) => {
  const m = /^([A-G])([#b♯♭]?)$/.exec(name);
  if (!m) return null;
  const shift = m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0;
  return mod(LETTER[m[1]] + shift);
};
export const pcToNote = (pc, flats = false) => (flats ? FLAT : SHARP)[mod(pc)];

// Quality name to intervals above the root.
const QUALITY = {
  '': [0, 4, 7], m: [0, 3, 7], 5: [0, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], mmaj7: [0, 3, 7, 11],
  9: [0, 2, 4, 7, 10], m9: [0, 2, 3, 7, 10], maj9: [0, 2, 4, 7, 11],
  11: [0, 2, 5, 7, 10], m11: [0, 3, 5, 7, 10], 13: [0, 4, 7, 9, 10],
  69: [0, 2, 4, 7, 9], add9: [0, 2, 4, 7], madd9: [0, 2, 3, 7], add11: [0, 4, 5, 7],
  sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], '7sus2': [0, 2, 7, 10],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8],
  '7#5': [0, 4, 8, 10], '7b5': [0, 4, 6, 10], '7#9': [0, 3, 4, 7, 10], '7b9': [0, 1, 4, 7, 10],
};

function normalQuality(q) {
  let s = q.replace(/[()\s]/g, '').replace(/♯/g, '#').replace(/♭/g, 'b');
  s = s.replace(/^(min|mi|-)/, 'm').replace(/^(Maj|MAJ|Ma|ma(?!j)|M(?!aj))/, 'maj').replace(/Δ7?/, 'maj7');
  s = s.replace(/°|º/, 'dim').replace(/^o(?=7|$)/, 'dim').replace(/ø7?/, 'm7b5').replace(/^\+/, 'aug');
  s = s.replace(/^mmaj7$/i, 'mmaj7').replace(/^mM7$/, 'mmaj7').replace(/^sus$/, 'sus4').replace(/^7sus$/, '7sus4');
  s = s.replace(/^add2$/, 'add9').replace(/^2$/, 'sus2').replace(/^4$/, 'sus4').replace(/^6\/9$/, '69').replace(/^aug7$/, '7#5');
  return s === 'maj' ? '' : s;
}

// Returns null when the text is not a chord we understand.
export function parseChord(text) {
  const m = /^([A-G])([#b♯♭]?)(.*?)(?:\/([A-G][#b♯♭]?))?$/.exec(text.trim());
  if (!m) return null;
  const quality = normalQuality(m[3]);
  if (!Object.hasOwn(QUALITY, quality)) return null;
  const root = noteToPc(m[1] + m[2]);
  const bass = m[4] ? noteToPc(m[4]) : null;
  return { root, quality, suffix: m[3], bass, flat: /[b♭]/.test(m[2]) };
}

export function chordPcs(chord) {
  const set = new Set(QUALITY[chord.quality].map((i) => mod(chord.root + i)));
  if (chord.bass !== null) set.add(chord.bass);
  return [...set];
}

export function transposeChord(text, steps, flats) {
  if (!steps) return text;
  const c = parseChord(text);
  if (!c) return text;
  const name = pcToNote(c.root + steps, flats) + c.suffix;
  return c.bass === null ? name : `${name}/${pcToNote(c.bass + steps, flats)}`;
}

// Flat spelling reads better in F, Bb, Eb, Ab, Db and their relative minors.
export function prefersFlats(key) {
  const c = key && parseChord(key);
  if (!c) return false;
  const major = c.quality.startsWith('m') && !c.quality.startsWith('maj') ? mod(c.root + 3) : c.root;
  return [5, 10, 3, 8, 1].includes(major);
}

// Best fitting major or minor key for a list of chord names.
export function guessKey(names) {
  const chords = names.map(parseChord).filter(Boolean);
  if (!chords.length) return null;
  let best = null;
  for (let root = 0; root < 12; root++) {
    for (const minor of [false, true]) {
      const scale = (minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]).map((i) => mod(root + i));
      let score = 0;
      for (const c of chords) for (const pc of chordPcs(c)) score += scale.includes(pc) ? 1 : -2;
      const isTonic = (c) => c.root === root && (minor ? /^m(?!aj)/.test(c.quality) : !/^m(?!aj)/.test(c.quality));
      score += chords.filter(isTonic).length * 1.5;
      if (isTonic(chords[0])) score += 3;
      if (isTonic(chords.at(-1))) score += 4;
      if (!best || score > best.score) best = { score, root, minor };
    }
  }
  const sfx = best.minor ? 'm' : '';
  const sharp = pcToNote(best.root) + sfx;
  return prefersFlats(sharp) ? pcToNote(best.root, true) + sfx : sharp;
}

// ---------- Chord shapes ----------

export const INSTRUMENTS = {
  guitar: { name: 'Guitar', strings: [4, 9, 2, 7, 11, 4] },
  ukulele: { name: 'Ukulele', strings: [7, 0, 4, 9] },
};

// Frets from the lowest string up; x is muted. Second string holds fingers.
const GUITAR = {
  C: ['x32010', '-32-1-'], D: ['xx0232', '---132'], E: ['022100', '-231--'], G: ['320003', '21---3'], A: ['x02220', '--123-'],
  Am: ['x02210', '--231-'], Dm: ['xx0231', '---231'], Em: ['022000', '-23---'],
  A7: ['x02020', '--2-3-'], B7: ['x21202', '-213-4'], C7: ['x32310', '-3241-'], D7: ['xx0212', '---213'], E7: ['020100', '-2-1--'], G7: ['320001', '32---1'],
  Am7: ['x02010', '--2-1-'], Dm7: ['xx0211', '---211'], Em7: ['022030', '-12-4-'],
  Cmaj7: ['x32000', '-32---'], Dmaj7: ['xx0222', '---111'], Fmaj7: ['xx3210', '--321-'], Gmaj7: ['320002', '32---1'], Amaj7: ['x02120', '--213-'], Emaj7: ['021100', '-312--'],
  Asus2: ['x02200', '--12--'], Asus4: ['x02230', '--123-'], Dsus2: ['xx0230', '---13-'], Dsus4: ['xx0233', '---134'], Esus4: ['022200', '-234--'],
  Cadd9: ['x32030', '-21-3-'], Gsus4: ['3x0013', '3---14'], G6: ['320000', '21----'], A7sus4: ['x02030', '--1-3-'],
  'G/B': ['x20003', '-1---3'], 'D/F#': ['200232', '1--243'], 'C/G': ['332010', '342-1-'], 'Am/G': ['302210', '3-241-'], 'C/B': ['x22010', '-23-1-'], 'A/C#': ['x42220', '-4123-'], 'C/E': ['032010', '-32-1-'], 'G/F#': ['220003', '12---3'],
  F: ['133211', '134211'], Bm: ['x24432', '-13421'], Bb: ['x13331', '-12341'],
  Fadd9: ['xx3213', '--3214'],
};
// Movable shapes, root on the low E string or the A string.
const MOVE_E = {
  '': [[0, 2, 2, 1, 0, 0], '134211'], m: [[0, 2, 2, 0, 0, 0], '134111'], 7: [[0, 2, 0, 1, 0, 0], '131211'], m7: [[0, 2, 0, 0, 0, 0], '131111'],
  maj7: [[0, null, 1, 1, 0, null], '2-341-'], sus4: [[0, 2, 2, 2, 0, 0], '123411'], 5: [[0, 2, 2, null, null, null], '134---'], '7sus4': [[0, 2, 0, 2, 0, 0], '131411'],
};
const MOVE_A = {
  '': [[null, 0, 2, 2, 2, 0], '-12341'], m: [[null, 0, 2, 2, 1, 0], '-13421'], 7: [[null, 0, 2, 0, 2, 0], '-13141'], m7: [[null, 0, 2, 0, 1, 0], '-13121'],
  maj7: [[null, 0, 2, 1, 2, 0], '-13241'], sus2: [[null, 0, 2, 2, 0, 0], '-13411'], sus4: [[null, 0, 2, 2, 3, 0], '-12341'], 5: [[null, 0, 2, 2, null, null], '-134--'],
  '7sus4': [[null, 0, 2, 0, 3, 0], '-13141'], m7b5: [[null, 0, 1, 0, 1, null], '-1324-'],
};

const fromText = ([frets, fingers]) => ({
  frets: [...frets].map((f) => (f === 'x' ? null : +f)),
  fingers: [...fingers].map((f) => (f === '-' ? 0 : +f)),
});

function canonical(c) {
  const q = c.quality;
  const names = [pcToNote(c.root) + q, pcToNote(c.root, true) + q];
  if (c.bass !== null) return names.flatMap((n) => [`${n}/${pcToNote(c.bass)}`, `${n}/${pcToNote(c.bass, true)}`]);
  return names;
}

function withBarre(shape) {
  let barre = null;
  const first = shape.fingers.reduce((a, f, i) => (f === 1 ? [...a, i] : a), []);
  if (first.length > 1 && first.every((i) => shape.frets[i] === shape.frets[first[0]])) {
    barre = { fret: shape.frets[first[0]], from: first[0], to: first.at(-1) };
  }
  return { ...shape, barre };
}

// Small search for shapes not in the table: every chord tone, short stretch.
function searchShape(chord, strings) { return searchShapes(chord, strings, 1)[0] ?? null; }
function searchShapes(chord, strings, limit) {
  const pcs = chordPcs(chord);
  const uke = strings.length === 4;
  const found = new Map();
  for (let base = 0; base <= 9; base++) {
    const options = strings.map((open) => {
      const list = [];
      if (pcs.includes(open)) list.push(0);
      for (let f = Math.max(1, base); f <= base + 3; f++) if (pcs.includes(mod(open + f))) list.push(f);
      if (!uke) list.push(null);
      return list;
    });
    const walk = (i, frets) => {
      if (i < strings.length) { for (const f of options[i]) walk(i + 1, [...frets, f]); return; }
      const on = frets.map((f, s) => (f === null ? null : s)).filter((s) => s !== null);
      if (on.length < Math.min(4, strings.length)) return;
      for (let s = on[0]; s <= on.at(-1); s++) if (frets[s] === null) return;
      const sounding = on.map((s) => mod(strings[s] + frets[s]));
      const need = pcs.length > strings.length ? pcs.filter((p) => p !== mod(chord.root + 7)) : pcs;
      const missing = need.filter((p) => !sounding.includes(p)).length;
      if (missing > Math.max(0, need.length - strings.length)) return;
      if (!uke && sounding[0] !== (chord.bass ?? chord.root)) return;
      const held = frets.filter((f) => f);
      const low = held.length ? Math.min(...held) : 0;
      const high = held.length ? Math.max(...held) : 0;
      const lows = held.filter((f) => f === low).length;
      const open = frets.filter((f) => f === 0).length;
      const fingersNeeded = held.length > 4 || (lows > 1 && !open && held.length > 3) ? held.length - lows + 1 : held.length;
      if (fingersNeeded > 4) return;
      if (held.length > 4 && open) return;
      const cost = held.reduce((a, f) => a + f, 0) + (high - low) * 1.5 + held.length * 0.8 + (strings.length - on.length) * 2 + low;
      const key = frets.join(',');
      if (!found.has(key) || cost < found.get(key).cost) found.set(key, { cost, frets });
    };
    walk(0, []);
  }
  return [...found.values()].sort((a, b) => a.cost - b.cost).slice(0, limit).map(({ frets }) => ({ frets, fingers: autoFingers(frets) }));
}

function autoFingers(frets) {
  const held = frets.map((f, i) => ({ f, i })).filter((x) => x.f);
  const fingers = frets.map(() => 0);
  if (!held.length) return fingers;
  const low = Math.min(...held.map((x) => x.f));
  const lows = held.filter((x) => x.f === low);
  const open = frets.includes(0);
  const barre = lows.length > 1 && !open && held.length > 3;
  let next = 1;
  if (barre) { lows.forEach((x) => { fingers[x.i] = 1; }); next = 2; }
  else if (low === 2 && held.length < 4) next = held.length === 3 ? 1 : 2;
  else if (low >= 3 && held.length === 1) next = 3;
  held.filter((x) => !barre || x.f !== low).sort((a, b) => a.f - b.f || a.i - b.i).forEach((x) => { fingers[x.i] = Math.min(4, next++); });
  return fingers;
}

const UKE = {
  C: ['0003', '---3'], Am: ['2000', '2---'], F: ['2010', '2-1-'], C7: ['0001', '---1'], A: ['2100', '21--'], A7: ['0100', '-1--'],
  G: ['0232', '-132'], G7: ['0212', '-213'], D: ['2220', '123-'], Dm: ['2210', '231-'], Em: ['0432', '-321'], Gm: ['0231', '-231'],
  D7: ['2223', '1112'], E7: ['1202', '12-3'], E: ['4442', '2341'], Bb: ['3211', '3211'], Bm: ['4222', '3111'], B: ['4322', '3211'],
  Am7: ['0000', '----'], Cmaj7: ['0002', '---2'], Em7: ['0202', '-1-2'], Dm7: ['2213', '2314'], Fm: ['1013', '1-24'], Cm: ['0333', '-123'],
  Eb: ['0331', '-231'], Ab: ['5343', '3121'], B7: ['2322', '1211'], 'F#m': ['2120', '213-'], Gsus4: ['0233', '-123'], Fmaj7: ['5500', '23--'],
  'G#m': ['4342', '3241'],
};
// Other well-known ways to play a chord, offered when he taps it.
const UKE_MORE = { D7: ['2020'], E: ['1402'], Bb: ['3211'], G: ['4235'], C: ['5433'], Am: ['2003'], Fmaj7: ['2413'] };
// The small F comes right after the full barre: the usual way out of it.
const GUITAR_MORE = { F: ['xx3211'], Em7: ['020000'], D7: ['x00212'], G: ['320033', '355433'], C: ['x35553'], Gsus4: ['330013'], B7: ['x24242'] };

const cache = new Map();
// The ways he chose to play a chord, per instrument: { D7: '2,0,2,0' }.
let chosen = { guitar: {}, ukulele: {} };
let stamp = 0;
export function setChosenShapes(map) { chosen = { guitar: { ...map?.guitar }, ukulele: { ...map?.ukulele } }; cache.clear(); stamp++; }
// Changes whenever his chosen shapes change, so a cached song knows it is stale.
export const shapesStamp = () => stamp;
export const shapeKey = (text) => { const c = parseChord(text); return c ? canonical(c)[0] : text; };
export const shapeId = (shape) => shape.frets.map((f) => (f === null ? 'x' : f)).join(',');
const fromId = (id) => { const frets = id.split(',').map((f) => (f === 'x' ? null : +f)); return withBarre({ frets, fingers: autoFingers(frets) }); };

export function chordShape(text, instrument = 'guitar') {
  const id = `${instrument}:${text}`;
  if (!cache.has(id)) {
    const own = chosen[instrument]?.[shapeKey(text)];
    cache.set(id, (own && chordShapes(text, instrument).find((s) => shapeId(s) === own)) || findShape(text, instrument));
  }
  return cache.get(id);
}

// Every good way to play a chord, the usual one first.
const many = new Map();
export function chordShapes(text, instrument = 'guitar') {
  const id = `${instrument}:${text}`;
  if (many.has(id)) return many.get(id);
  const c = parseChord(text);
  const list = [];
  const add = (shape) => { if (shape && !list.some((s) => shapeId(s) === shapeId(shape))) list.push(shape); };
  if (c) {
    add(findShape(text, instrument));
    const more = instrument === 'ukulele' ? UKE_MORE : GUITAR_MORE;
    for (const n of canonical({ ...c, bass: instrument === 'ukulele' ? null : c.bass })) for (const f of more[n] ?? []) add(fromId([...f].join(',')));
    if (instrument === 'guitar' && c.bass === null) {
      for (const [table, low] of [[MOVE_E, c.root - 4], [MOVE_A, c.root - 9]]) {
        const m = table[c.quality];
        if (m) add(withBarre({ frets: m[0].map((o) => (o === null ? null : o + (mod(low) || 12))), fingers: [...m[1]].map((f) => (f === '-' ? 0 : +f)) }));
      }
    }
    const strings = INSTRUMENTS[instrument === 'ukulele' ? 'ukulele' : 'guitar'].strings;
    for (const s of searchShapes(instrument === 'ukulele' ? { ...c, bass: null } : c, strings, 8)) add(withBarre(s));
  }
  many.set(id, list);
  return list;
}

function findShape(text, instrument) {
  const c = parseChord(text);
  if (!c) return null;
  if (instrument === 'ukulele') {
    const simple = { ...c, bass: null };
    for (const n of canonical(simple)) if (UKE[n]) return withBarre(fromText(UKE[n]));
    const s = searchShape(simple, INSTRUMENTS.ukulele.strings);
    return s && withBarre(s);
  }
  for (const n of canonical(c)) if (GUITAR[n]) return withBarre(fromText(GUITAR[n]));
  if (c.bass === null) {
    const onE = mod(c.root - 4) || 12;
    const onA = mod(c.root - 9) || 12;
    const options = [[MOVE_E[c.quality], onE], [MOVE_A[c.quality], onA]].filter(([s]) => s).sort((a, b) => a[1] - b[1]);
    if (options.length) {
      const [[offsets, fingers], fret] = options[0];
      return withBarre({ frets: offsets.map((o) => (o === null ? null : o + fret)), fingers: [...fingers].map((f) => (f === '-' ? 0 : +f)) });
    }
  }
  const s = searchShape(c, INSTRUMENTS.guitar.strings);
  return s ? withBarre(s) : findShape(text.replace(/\/.*$/, ''), instrument === 'guitar' && c.bass !== null ? 'guitar' : 'none');
}

// ---------- Difficulty, from the guitar teacher's rubric ----------

const AWKWARD = {
  guitar: new Set(['B7', 'C7', 'G7', 'Fmaj7']),
  // Eb 0331 is a stretch, not a barre.
  ukulele: new Set(['D', 'Em', 'Gm', 'Eb', 'D#']),
};
const HARD_UKE = new Set(['Bb', 'A#', 'Bm', 'E']);

export function shapeLevel(name, instrument) {
  const c = parseChord(name);
  if (!c) return 0;
  const plain = pcToNote(c.root, c.flat) + c.quality;
  const shape = chordShape(name, instrument);
  if (instrument === 'ukulele' && HARD_UKE.has(plain)) return 2;
  // On guitar a barre over four strings or more is a real barre, a shorter one is awkward.
  // On ukulele a little barre (D7, A7 up the neck) is a common shape: awkward, not hard.
  if (shape?.barre) return instrument === 'guitar' && shape.barre.to - shape.barre.from >= 3 ? 2 : 1;
  if (AWKWARD[instrument].has(plain) || (c.bass !== null && instrument === 'guitar')) return 1;
  const held = shape ? shape.frets.filter((f) => f).length : 4;
  const highest = shape ? Math.max(0, ...shape.frets.map((f) => f ?? 0)) : 9;
  return held > 3 || highest > 4 ? 1 : 0;
}

// How hard a song is, 1 to 5, from four things a teacher looks at:
// the hardest shape (barres weigh most), how many chords, how fast they change,
// and technique (picking, riffs, odd bars).
//   play: { changesPerBar, tempo, beats, picking, riffs, meter }
export function difficulty(names, { instrument = 'guitar', changesPerBar = 1, tempo = 90, beats = 4, picking = false, riffs = false, meter = false } = {}) {
  const list = names.filter((n) => parseChord(n));
  if (!list.length) return { level: 1, reason: 'No chords yet', barres: [], points: {} };
  const distinct = [...new Set(list)];
  // Power chords in a riff are one thing to learn, not one chord each.
  const power = (n) => /^[A-G][#b♯♭]?5$/.test(n);
  const count = distinct.filter((n) => !power(n)).length + (distinct.some(power) ? 1 : 0);
  const barres = distinct.filter((n) => shapeLevel(n, instrument) === 2);
  const share = list.filter((n) => barres.includes(n)).length / list.length;
  const awkward = distinct.filter((n) => shapeLevel(n, instrument) === 1);
  const points = {
    shape: barres.length ? (share > 0.25 ? 3 : 2) : awkward.length > 2 ? 1 : 0,
    chords: count <= 3 ? 0 : count <= 5 ? 1 : count <= 8 ? 2 : 3,
    // Chord changes per second at the song's tempo.
    speed: (() => { const perSecond = (changesPerBar * tempo) / beats / 60; return perSecond >= 1.2 ? 2 : perSecond >= 0.6 ? 1 : 0; })(),
    technique: (picking ? 1 : 0) + (riffs ? 1 : 0) + (meter ? 1 : 0),
  };
  const total = points.shape + points.chords + points.speed + points.technique;
  let level = total <= 1 ? 1 : total <= 3 ? 2 : total <= 5 ? 3 : total <= 7 ? 4 : 5;
  // A real barre is the big hurdle for a beginner: never below Medium.
  if (barres.length) level = Math.max(3, level);
  const why = [
    barres.length && `${barres.slice(0, 2).join(' and ')} barre`,
    points.chords >= 2 && `${count} chords`,
    points.speed === 2 && 'quick changes',
    picking && 'picking',
    riffs && 'riffs',
    meter && 'changing bars',
  ].filter(Boolean);
  const reason = why.length ? why.slice(0, 2).join(', ') : `${count} open chord${count === 1 ? '' : 's'}`;
  return { level, reason, barres, points };
}

// The change worth practising: of the neighbouring pairs of different chords,
// the one with the highest shape cost (hard shapes, and how many fingers move).
// Pairs heard at least twice come first, ties go to the most frequent.
// Returns { a, b, key: 'a>b', count, cost } or null.
export function hardestPair(events, instrument = 'guitar') {
  const names = events.filter((e) => !e.rest && parseChord(e.name)).map((e) => e.name);
  const pairs = new Map();
  for (let i = 1; i < names.length; i++) {
    const [x, y] = [names[i - 1], names[i]];
    if (x === y) continue;
    const key = pairs.has(`${y}>${x}`) ? `${y}>${x}` : `${x}>${y}`;
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const cost = (a, b) => {
    const sa = chordShape(a, instrument);
    const sb = chordShape(b, instrument);
    const moved = sa && sb ? sa.frets.filter((f, i) => f !== sb.frets[i] && (f || sb.frets[i])).length / sa.frets.length : 1;
    return shapeLevel(a, instrument) + shapeLevel(b, instrument) + moved;
  };
  const list = [...pairs].map(([key, count]) => { const [a, b] = key.split('>'); return { a, b, key, count, cost: cost(a, b) }; });
  const often = list.filter((p) => p.count >= 2);
  const pick = (often.length ? often : list).sort((p, q) => q.cost - p.cost || q.count - p.count)[0];
  return pick ? { a: pick.a, b: pick.b, key: pick.key, count: pick.count, cost: pick.cost } : null;
}

// Same sounding key, friendlier shapes: capo 0 to 5 with the fewest barres.
export function easiestCapo(soundingNames, instrument = 'guitar', flats = false) {
  let best = null;
  for (let capo = 0; capo <= 5; capo++) {
    const names = soundingNames.map((n) => transposeChord(n, -capo, flats));
    const score = names.reduce((a, n) => a + [0, 1, 4][shapeLevel(n, instrument)], 0) / names.length + capo * 0.02;
    if (!best || score < best.score - 1e-9) best = { capo, score };
  }
  return best.capo;
}

// ---------- Colour ----------

// How a chord is written and coloured: the root, the rest of the name, and
// which shade of the root colour it gets. The colours are in css/chords.css.
export function chordLook(text) {
  const c = parseChord(text);
  if (!c) return { root: text, extra: '', pc: null, shade: '' };
  const [, root, extra] = /^([A-G][#b♯♭]?(?:m(?!aj))?)(.*)$/.exec(text.trim());
  const shade = c.bass === null && c.quality === '' ? '' : c.bass === null && c.quality === 'm' ? 'minor' : 'light';
  return { root, extra, pc: c.root, shade };
}
