// Runs sound through the same chain as the app and scores the result.
import { rms, chroma } from '../js/audio.js';
import { Follower } from '../js/follow.js';
import { perform, entry } from './synth.js';

export const SIZE = 8192;
export const HOP = 1 / 15;

// Sound to frames, so one performance can be replayed with other settings.
export function frames({ audio, sr }) {
  const list = [];
  for (let t = 0.2; t * sr < audio.length; t += HOP) {
    const end = Math.round(t * sr);
    const buf = new Float32Array(SIZE);
    const part = audio.subarray(Math.max(0, end - SIZE), end);
    buf.set(part, SIZE - part.length);
    list.push({ chroma: chroma(buf, sr), level: rms(buf), time: t });
  }
  return list;
}

const seq = (names, dur, times = 1) => Array.from({ length: times }, () => names).flat().map((name) => ({ name, dur }));

// Each case: what is played. `song` is what the app expects, if different, and
// `truth` maps each played item to the index that should then be showing.
export const CASES = {
  'G D Em C': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4) }),
  'C Am F G': () => ({ play: seq(['C', 'Am', 'F', 'G'], 2, 4) }),
  'C Am F G, one strum per chord': () => ({ play: seq(['C', 'Am', 'F', 'G'], 2.5, 3), opt: { strumsPer: 1 } }),
  'A A E E repeats': () => ({ play: seq(['A', 'A', 'E', 'E'], 2, 4) }),
  'A A A A E E A A, slower than guessed': () => ({ play: seq(['A', 'A', 'A', 'A', 'E', 'E', 'A', 'A'], 3.2, 2) }),
  'G D Em C, 1 s each': () => ({ play: seq(['G', 'D', 'Em', 'C'], 1, 6), opt: { gap: 0.25 } }),
  'C Am F G, 1 s each': () => ({ play: seq(['C', 'Am', 'F', 'G'], 1, 6), opt: { gap: 0.25 } }),
  'near twins Cmaj7 Em G Em C Am': () => ({ play: seq(['Cmaj7', 'Em', 'G', 'Em', 'C', 'Am'], 2, 3) }),
  'sevenths E7 A7 D7 G7 Cmaj7 B7': () => ({ play: seq(['E7', 'A7', 'D7', 'G7', 'Cmaj7', 'B7'], 2, 2) }),
  'same root D Dsus4 D A Asus2 A': () => ({ play: seq(['D', 'Dsus4', 'D', 'A', 'Asus2', 'A'], 2, 2) }),
  'power A5 D5 E5 G5': () => ({ play: seq(['A5', 'D5', 'E5', 'G5'], 2, 4) }),
  'capo 3 G D Em C': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { capo: 3 } }),
  'uke C Am F G': () => ({ play: seq(['C', 'Am', 'F', 'G'], 2, 4), opt: { inst: 'uke' } }),
  'uke C G7 F Em Dm A7': () => ({ play: seq(['C', 'G7', 'F', 'Em', 'Dm', 'A7'], 2, 2), opt: { inst: 'uke' } }),
  '30 cents flat or sharp': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { detune: 30 } }),
  'open strings hit between chords': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { openUp: 0.7 } }),
  'singing along, half as loud': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { sing: 0.5 } }),
  'singing along, equally loud': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { sing: 1 } }),
  'noisy room, 10 dB': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { snr: 10 } }),
  'full bass, not a phone mic': () => ({ play: seq(['G', 'D', 'Em', 'C'], 2, 4), opt: { phone: false } }),
  'slow 4 s, Bm G D A Cadd9': () => ({ play: seq(['Bm', 'G', 'D', 'A', 'Cadd9'], 4, 2) }),
  'power chord shown, full chord played': () => ({ play: seq(['A', 'D', 'E', 'G'], 2, 4), song: seq(['A5', 'D5', 'E5', 'G5'], 2, 4) }),
  'wrong chord once (Bm for D)': () => {
    const play = seq(['G', 'D', 'Em', 'C'], 2, 4);
    play[5] = { name: 'Bm', dur: 2 };
    return { play, song: seq(['G', 'D', 'Em', 'C'], 2, 4), excuse: [5] };
  },
  'one chord left out': () => {
    const song = seq(['G', 'D', 'Em', 'C'], 2, 4);
    return { play: song.filter((_, i) => i !== 5), song, truth: (i) => (i < 5 ? i : i + 1) };
  },
  'pause of 5 s mid song': () => {
    const song = seq(['G', 'D', 'Em', 'C'], 2, 3);
    return { play: [...song.slice(0, 6), { name: null, dur: 5 }, ...song.slice(6)], song, truth: (i) => (i < 6 ? i : i - 1) };
  },
};

export function prepare(name, seed, extra = {}) {
  const c = CASES[name]();
  const opt = { sr: seed % 2 ? 48000 : 44100, ...c.opt, ...extra, seed };
  const song = (c.song || c.play).map((e) => entry(e.name, opt.inst, opt.capo));
  const take = perform(c.play, opt);
  return { frames: frames(take), song, times: take.times, end: take.total - 1.5, truth: c.truth || ((i) => i), excuse: c.excuse || [], strums: c.play.map((p) => !!p.name) };
}

// inSync: share of playing time on the right index, reaction time included.
// hit: share of chord changes followed within 1 s. late: reaction times.
export function score(p, tuning) {
  const f = new Follower({ chords: p.song, tuning });
  const path = p.frames.map((fr) => ({ t: fr.time, i: f.push(fr).index }));
  let good = 0, all = 0, ahead = 0, hits = 0, changes = 0;
  const late = [];
  for (const { t, i } of path) {
    if (t < p.times[0] || t > p.end) continue;
    let k = p.times.length - 1;
    while (k > 0 && p.times[k] > t) k--;
    if (p.excuse.includes(k)) continue;
    all++;
    if (i === p.truth(k)) good++;
    if (i > p.truth(k)) ahead++;
  }
  for (let k = 1; k < p.times.length; k++) {
    const want = p.truth(k);
    if (want === p.truth(k - 1) || p.excuse.includes(k)) continue;
    changes++;
    const stop = p.times[k + 1] ?? p.end;
    const at = path.find((q) => q.t >= p.times[k] - 0.3 && q.t < stop && q.i === want);
    if (!at) continue;
    const l = at.t - p.times[k];
    late.push(l);
    if (l <= 1) hits++;
  }
  return { inSync: good / all, ahead: ahead / all, hit: hits / changes, late, endOk: path.at(-1).i === p.song.length - 1 };
}

export const quantile = (a, q) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(q * a.length))];

export function summary(takes, tuning) {
  const r = takes.map((p) => score(p, tuning));
  const avg = (f) => r.reduce((s, v) => s + f(v), 0) / r.length;
  const late = r.flatMap((v) => v.late);
  return {
    inSync: avg((v) => v.inSync), worst: Math.min(...r.map((v) => v.inSync)), ahead: avg((v) => v.ahead),
    hit: avg((v) => v.hit), median: quantile(late, 0.5), p95: quantile(late, 0.95), endOk: avg((v) => (v.endOk ? 1 : 0)),
  };
}

// Sound that should not move the song. Returns the number of moves.
export function moves(audio, sr, names, opt = {}) {
  const f = new Follower({ chords: names.map((n) => entry(n)), ...opt });
  return frames({ audio, sr }).reduce((n, fr) => n + f.push(fr).moved, 0);
}
