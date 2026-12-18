// Test signals: plucked strings, strums, pink noise, speech like sound.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hz = (midi, cents = 0) => 440 * 2 ** ((midi - 69 + cents / 100) / 12);

// Karplus-Strong with exact tuning: integer delay, two point low pass, all pass.
export function pluck(f, sr, seconds, rand, { t60 = 4, bright = 0.5, pos = 0.18 } = {}) {
  const w = (2 * Math.PI * f) / sr;
  const s = 0.5 - 0.35 * bright; // low pass mix
  const lpDelay = Math.atan2(s * Math.sin(w), 1 - s + s * Math.cos(w)) / w;
  const total = sr / f - lpDelay;
  let n = Math.floor(total - 0.3);
  const frac = total - n;
  const c = Math.sin(((1 - frac) * w) / 2) / Math.sin(((1 + frac) * w) / 2);
  const g = 10 ** (-3 / (f * t60));
  const line = new Float64Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    lp += (0.35 + 0.4 * bright) * (rand() * 2 - 1 - lp);
    line[i] = lp;
  }
  const p = Math.max(1, Math.round(pos * n));
  const ex = line.map((v, i) => v - line[(i - p + n) % n]);
  let mean = 0;
  for (const v of ex) mean += v / n;
  let e = 0;
  for (let i = 0; i < n; i++) { ex[i] -= mean; e += ex[i] ** 2 / n; }
  e = Math.sqrt(e) || 1;
  for (let i = 0; i < n; i++) line[i] = ex[i] / e;
  const out = new Float32Array(Math.round(seconds * sr));
  let x1 = 0, ax = 0, ay = 0;
  for (let i = 0, k = 0; i < out.length; i++) {
    const x = line[k];
    out[i] = x;
    const y = (1 - s) * x + s * x1;
    x1 = x;
    const z = c * y + ax - c * ay;
    ax = y; ay = z;
    line[k] = g * z;
    if (++k === n) k = 0;
  }
  return out;
}

export function pink(n, rand) {
  const out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) {
    const w = rand() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    out[i] = b0 + b1 + b2 + w * 0.1848;
  }
  return out;
}

export function level(buf) {
  let s = 0;
  for (const v of buf) s += v * v;
  return Math.sqrt(s / buf.length);
}

export function scaleTo(buf, target) {
  const g = target / (level(buf) || 1);
  for (let i = 0; i < buf.length; i++) buf[i] *= g;
  return buf;
}

// Pulse train through moving formants. With notes it sings, without it talks.
export function voice(seconds, sr, rand, notes = null) {
  const n = Math.round(seconds * sr);
  const out = new Float32Array(n);
  let phase = 0;
  const st = [0, 0, 0, 0, 0, 0];
  let i = 0;
  let prev = 120;
  while (i < n) {
    const talk = !notes;
    const len = Math.round((talk ? 0.1 + 0.2 * rand() : 0.3 + 0.6 * rand()) * sr);
    const pause = rand() < (talk ? 0.18 : 0.25) ? Math.round((0.05 + 0.4 * rand()) * sr) : 0;
    const f1 = 300 + 500 * rand();
    const f2 = 900 + 1300 * rand();
    const noisy = talk && rand() < 0.2;
    const from = talk ? prev * (0.9 + 0.2 * rand()) : 0;
    const to = talk ? 90 + 90 * rand() : 0;
    prev = to || prev;
    const note = notes ? notes(i / sr, rand) : 0;
    for (let k = 0; k < len && i < n; k++, i++) {
      const u = k / len;
      const f = talk ? from + (to - from) * u : hz(note, 25 * Math.sin((2 * Math.PI * 5.5 * k) / sr));
      phase += f / sr;
      let x = 0;
      if (phase >= 1) { phase -= 1; x = 1; }
      x = noisy ? (rand() - 0.5) * 0.3 : x - f / sr;
      let y = 0;
      for (const [q, fc, bw, g] of [[0, f1, 80, 1], [1, f2, 120, 0.5], [2, 2700, 200, 0.2]]) {
        const r = Math.exp((-Math.PI * bw) / sr);
        const v = x + 2 * r * Math.cos((2 * Math.PI * fc) / sr) * st[2 * q] - r * r * st[2 * q + 1];
        st[2 * q + 1] = st[2 * q];
        st[2 * q] = v;
        y += v * g * (1 - r) * 10;
      }
      out[i] = y * Math.sin(Math.PI * u) ** 0.5;
    }
    i += pause;
  }
  return out;
}

const GUITAR = [40, 45, 50, 55, 59, 64];
const UKE = [67, 60, 64, 69];
const x = null;
const G = {
  C: [x, 3, 2, 0, 1, 0], D: [x, x, 0, 2, 3, 2], Em: [0, 2, 2, 0, 0, 0], G: [3, 2, 0, 0, 0, 3],
  Am: [x, 0, 2, 2, 1, 0], F: [1, 3, 3, 2, 1, 1], A: [x, 0, 2, 2, 2, 0], E: [0, 2, 2, 1, 0, 0],
  Cmaj7: [x, 3, 2, 0, 0, 0], E7: [0, 2, 0, 1, 0, 0], A7: [x, 0, 2, 0, 2, 0], D7: [x, x, 0, 2, 1, 2],
  G7: [3, 2, 0, 0, 0, 1], Bm: [x, 2, 4, 4, 3, 2], 'F#m': [2, 4, 4, 2, 2, 2], Dsus4: [x, x, 0, 2, 3, 3], Asus2: [x, 0, 2, 2, 0, 0],
  A5: [x, 0, 2, 2, x, x], D5: [x, x, 0, 2, 3, x], E5: [0, 2, 2, x, x, x], G5: [3, x, 0, 0, 3, 3],
  Cadd9: [x, 3, 2, 0, 3, 3], Dm: [x, x, 0, 2, 3, 1], B7: [x, 2, 1, 2, 0, 2],
};
const U = {
  C: [0, 0, 0, 3], Am: [2, 0, 0, 0], F: [2, 0, 1, 0], G: [0, 2, 3, 2], Em: [0, 4, 3, 2], D: [2, 2, 2, 0],
  G7: [0, 2, 1, 2], C7: [0, 0, 0, 1], A: [2, 1, 0, 0], Dm: [2, 2, 1, 0], E7: [1, 2, 0, 2], Cmaj7: [0, 0, 0, 2],
  Bm: [4, 2, 2, 2], A7: [0, 1, 0, 0],
};
const ROOT = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function voicing(name, inst, capo = 0) {
  const open = inst === 'uke' ? UKE : GUITAR;
  return (inst === 'uke' ? U : G)[name].map((f, i) => (f === null ? null : open[i] + f + capo));
}

export function entry(name, inst = 'guitar', capo = 0) {
  const pcs = [...new Set(voicing(name, inst, capo).filter((m) => m !== null).map((m) => m % 12))];
  return { pcs, root: (ROOT[name[0]] + capo) % 12 };
}

// Play a list of {name, dur} and return the sound plus the true start times.
export function perform(list, opt) {
  const {
    seed, sr = 48000, inst = 'guitar', capo = 0, gap = 0.5, snr = 20, detune = 12, lead = 1,
    tail = 1.5, sing = 0, openUp = 0, strumsPer = 0, phone = true, jitter = 0.03,
  } = opt;
  const rand = rng(seed);
  const total = lead + list.reduce((s, c) => s + c.dur, 0) + tail;
  const out = new Float32Array(Math.ceil(total * sr));
  const strings = inst === 'uke' ? 4 : 6;
  const global = (rand() * 2 - 1) * detune * 0.7;
  const cents = Array.from({ length: strings }, () => global + (rand() * 2 - 1) * detune * 0.5);
  const gain = Array.from({ length: strings }, () => 0.65 + 0.6 * rand());
  const bright = 0.2 + 0.7 * rand();
  const pos = 0.1 + 0.15 * rand();
  const ringing = new Array(strings).fill(null);
  const events = []; // {at, string, midi or null (damp), amp}
  const times = [];
  const openNotes = voicing(inst === 'uke' ? 'C' : 'Em', inst, capo).map((m, i) => (inst === 'uke' ? UKE[i] : GUITAR[i]) + capo);
  let t = lead;
  for (const c of list) {
    times.push(t);
    const step = strumsPer ? c.dur / strumsPer : gap;
    const count = Math.max(1, Math.round(c.dur / step));
    const notes = c.name ? voicing(c.name, inst, capo) : null;
    for (let k = 0; k < count && notes; k++) {
      if (k && rand() < 0.12) continue; // a missed strum
      const up = k % 2 === 1;
      const at = t + k * step + (k ? (rand() * 2 - 1) * jitter : 0);
      const transit = openUp && k === count - 1 && count > 1 && rand() < openUp;
      const set = transit ? openNotes : notes;
      const order = [...Array(strings).keys()];
      if (up) order.reverse();
      const spread = 0.006 + 0.012 * rand();
      const loud = (k === 0 ? 1 : 0.6 + 0.3 * rand()) * (up ? 0.75 : 1);
      order.forEach((q, j) => {
        if (set[q] === null) {
          if (k === 0 && rand() < 0.5) events.push({ at, q, midi: null });
          return;
        }
        if (up && j > 3 && rand() < 0.6) return; // up strums miss the low strings
        events.push({ at: at + j * spread, q, midi: set[q], amp: loud * (0.75 + 0.5 * rand()) * gain[q] });
      });
    }
    if (!notes) for (let q = 0; q < strings; q++) events.push({ at: t, q, midi: null });
    t += c.dur;
  }
  for (let q = 0; q < strings; q++) events.push({ at: t + (opt.ring ?? 0.3), q, midi: null });
  events.sort((a, b) => a.at - b.at);
  for (const e of events) {
    const at = Math.max(0, Math.round(e.at * sr));
    const old = ringing[e.q];
    if (old) old.end = at;
    ringing[e.q] = e.midi === null ? null : (e.note = { at, midi: e.midi, amp: e.amp, end: out.length });
  }
  const fade = Math.round(0.012 * sr);
  for (const { note, q } of events) {
    if (!note) continue;
    const len = Math.min(note.end + fade, out.length) - note.at;
    if (len <= 0) continue;
    const t60 = (inst === 'uke' ? 1.6 : 4.5) * (200 / hz(note.midi)) ** 0.4;
    const y = pluck(hz(note.midi, cents[q]), sr, len / sr, rand, { t60, bright, pos });
    const stop = note.end - note.at;
    for (let i = 0; i < y.length && note.at + i < out.length; i++) {
      const g = i < stop ? 1 : 1 - (i - stop) / fade;
      out[note.at + i] += y[i] * note.amp * Math.max(0, g);
    }
  }
  if (phone) highpass(highpass(out, 110, sr), 110, sr);
  scaleTo(out, 0.06);
  if (sing) {
    const v = voice(total, sr, rand, (at) => {
      let i = times.length - 1;
      while (i > 0 && times[i] > at) i--;
      const pcs = list[i].name ? entry(list[i].name, inst, capo).pcs : [0];
      // Mostly chord notes, otherwise a C major scale note.
      const pc = rand() < 0.65 ? pcs[Math.floor(rand() * pcs.length)] : [0, 2, 4, 5, 7, 9, 11][Math.floor(rand() * 7)];
      return 48 + pc;
    });
    scaleTo(v, 0.06 * sing);
    for (let i = 0; i < out.length; i++) out[i] += v[i];
  }
  const noise = scaleTo(pink(out.length, rand), 0.06 * 10 ** (-snr / 20));
  for (let i = 0; i < out.length; i++) out[i] += noise[i];
  return { audio: out, times, total, sr };
}

function highpass(buf, fc, sr) {
  const a = Math.exp((-2 * Math.PI * fc) / sr);
  let px = 0, py = 0;
  for (let i = 0; i < buf.length; i++) {
    const y = a * (py + buf[i] - px);
    px = buf[i]; py = y; buf[i] = y;
  }
  return buf;
}
