// Follow engine: decides when the player has moved on to the next chord.
// Pure logic. No DOM, no audio, no clock of its own.

const TUNING = {
  smooth: 0.05, // seconds, chroma smoothing
  minFit: 0.72, // a chord must at least look like this much of itself
  margin: 0.05, // how much better the next chord must fit
  need: 0.08, // evidence (margin times seconds) for a normal move
  hold: 0.2, // seconds the next chord must keep winning
  other: 0.06, // how much an unrelated triad may beat the next chord
  skipHold: 0.6,
  skipNeed: 0.2,
  lost: 0.85, // below this fit the current chord is clearly gone
  relax: 0.04, // extra leniency when overdue and lost
  steady: 0.9, // likeness to the previous frame, speech glides and fails this
  settle: 1.2,
  leanGap: 0.2,
  leanMax: 0.15,
  unheard: 2, // evidence multiplier until the current chord has been heard
  stale: 2.5, // evidence multiplier without a fresh strum
  heardFor: 0.35, // seconds one song chord must clearly win to count as played
  clear: 0.03, // how much it must beat every other chord of the song
  ahead: 16, // how many chord changes ahead a pattern may be found
  behind: 3, // and how many back
};

const norm = (v) => {
  let s = 0;
  for (const x of v) s += x * x;
  s = Math.sqrt(s);
  return s > 0 ? Array.from(v, (x) => x / s) : Array.from(v, () => 0);
};

const dot = (a, b) => {
  let s = 0;
  for (let i = 0; i < 12; i++) s += a[i] * b[i];
  return s;
};

// What a chord looks like after chroma(): its notes plus some harmonics.
function template(pcs, root) {
  const t = new Array(12).fill(0);
  for (const raw of new Set(pcs.map((p) => ((p % 12) + 12) % 12))) {
    const w = raw === root ? 1.1 : 1;
    t[raw] += w;
    t[(raw + 7) % 12] += 0.15 * w;
    t[(raw + 4) % 12] += 0.05 * w;
  }
  return norm(t);
}

const TRIADS = [];
for (let r = 0; r < 12; r++) {
  for (const third of [3, 4]) TRIADS.push({ root: r, tpl: template([r, r + third, r + 7], r) });
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export class Follower {
  #chords;
  #t;
  #start;
  #index = 0;
  #runs = [];
  #keys = [];

  constructor({ chords, secondsPerChord = 2.5, tuning = {} }) {
    this.#t = { ...TUNING, ...tuning };
    this.#start = secondsPerChord;
    this.#chords = chords.map((c) => {
      const pcs = [...new Set(c.pcs.map((p) => ((p % 12) + 12) % 12))].sort((a, b) => a - b);
      return { key: pcs.join(), root: ((c.root % 12) + 12) % 12, tpl: template(pcs, c.root) };
    });
    // The song as a list of changes: equal chords in a row are one run.
    this.#chords.forEach((c, i) => { if (this.#runs.at(-1)?.key !== c.key) this.#runs.push({ key: c.key, first: i }); });
    this.#keys = [...new Map(this.#chords.map((c) => [c.key, c])).values()];
    this.reset();
  }

  get index() {
    return this.#index;
  }

  // Learned seconds per entry, handy for a progress hint in the UI.
  get secondsPerChord() {
    return this.pace;
  }

  // Back to the first chord, forgetting tempo and room noise.
  reset() {
    this.paces = [this.#start];
    this.pace = this.#start;
    this.floor = null;
    this.peak = 0;
    this.tonal = 0;
    this.last = null;
    this.prevRaw = null;
    this.heard = [];
    this.#arrive(0, null, false);
  }

  // The player tapped a chord. Tempo and noise level are kept.
  jump(index) {
    const top = Math.max(0, this.#chords.length - 1);
    this.#arrive(clamp(Math.round(index) || 0, 0, top), null, false);
  }

  #arrive(index, time, clean) {
    this.#index = index;
    this.enteredAt = time; // when this entry started, null until it is heard
    this.runFrom = index; // first entry of the current run of equal chords
    this.runAt = time;
    this.runClean = clean; // may this run teach us the tempo?
    this.smooth = null;
    this.known = false; // has the current chord itself been heard?
    this.onsetAt = -1e9;
    this.played = 0; // seconds of active playing in this entry
    this.next = { sum: 0, since: null };
    this.skip = { sum: 0, since: null };
    this.low = Infinity;
    this.lean = -1; // how far the current chord already leans to the next
  }

  push({ chroma, level, time }) {
    const t = this.#t;
    const dt = this.last === null ? 0.066 : clamp(time - this.last, 0, 0.2);
    this.last = time;
    const raw = norm(chroma);
    let tonal = 0;
    for (const q of TRIADS) tonal = Math.max(tonal, dot(raw, q.tpl));

    const hearing = this.#gate(level, tonal, dt);
    const here = this.#index;
    const cur = this.#chords[here];
    if (!hearing || !cur) {
      this.next = { sum: 0, since: null };
      this.skip = { sum: 0, since: null };
      this.low = Math.min(this.low, level);
      if (!hearing) this.smooth = this.prevRaw = null;
      return { index: here, moved: false, hearing, confidence: 0 };
    }

    const steady = !this.prevRaw || dot(raw, this.prevRaw) > t.steady;
    this.prevRaw = raw;
    const onset = this.#onset(level, time);
    const a = this.smooth ? 1 - Math.exp(-dt / t.smooth) : 1;
    this.smooth = this.smooth ? this.smooth.map((v, i) => v + a * (raw[i] - v)) : raw;
    const s = norm(this.smooth);

    const fit = dot(s, cur.tpl);
    const found = this.#listen(s, time, dt);
    if (found !== null) return this.#move(found, time, s, fit);
    const triads = TRIADS.map((q) => dot(s, q.tpl));
    // Best triad on another root. A full A where the song says A5 is fine.
    const rival = (root) => triads.reduce((m, v, i) => (TRIADS[i].root === root ? m : Math.max(m, v)), 0);
    if (fit > t.minFit && fit > rival(cur.root) - 0.1) {
      this.known = true;
      if (this.enteredAt === null) this.enteredAt = this.runAt = time;
    }
    const gap = time - this.onsetAt;
    if (this.enteredAt !== null && gap < Math.max(1.2, 1.25 * this.pace)) this.played += dt;

    // The exit is the first entry ahead that is a different chord.
    let exit = here + 1;
    while (exit < this.#chords.length && this.#chords[exit].key === cur.key) exit++;
    const target = this.#chords[exit];

    if (target) {
      const extra = exit - here - 1;
      const phase = this.played / this.pace;
      let scale = phase < 0.4 ? 1.6 : phase > 0.85 ? 0.8 : 1;
      if (!this.known) scale *= t.unheard;
      if (gap > 1.2) scale *= t.stale;
      scale *= 1 + 0.5 * Math.min(extra, 3);
      const fNext = dot(s, target.tpl);
      // Overdue and no longer sounding like the current chord: be less strict
      // about unusual voicings, so one odd chord cannot block the song.
      const late = this.known && phase > 1.2 && fit < t.lost ? t.relax : 0;
      const ok = fNext > t.minFit - late / 2 && fNext > rival(target.root) - t.other - late;
      const by = lead(target, cur, fNext, fit);
      // Near twins: remember how this player's version of the current chord
      // leans, and ask for a change from that.
      if (this.known && time - this.enteredAt < t.settle) this.lean += (by - this.lean) * (1 - Math.exp(-dt / 0.3));
      const margin = t.margin + clamp(this.lean + t.leanGap, 0, t.leanMax);
      const win = !ok ? -t.margin : steady ? by - margin : 0;
      if (gather(this.next, win, dt, time, t.need * scale, t.hold * Math.max(1, scale * 0.8))) {
        return this.#move(exit, time, s, fNext);
      }

      // The player may have left one chord out, or we may have missed it.
      const after = this.#chords[here + 2];
      if (extra === 0 && after && after.key !== cur.key && after.key !== target.key) {
        const f = dot(s, after.tpl);
        const strong = f > t.minFit + 0.06 && f > rival(after.root) - t.other / 2;
        const w = strong ? Math.min(lead(after, cur, f, fit), lead(after, target, f, fNext)) - t.margin : -2 * t.margin;
        if (gather(this.skip, w, dt, time, t.skipNeed * (this.known ? 1 : 1.5), t.skipHold)) {
          return this.#move(here + 2, time, s, f);
        }
      }
    }

    // Same chord again: only the tempo can tell, and only while strumming.
    if (exit > here + 1 && this.enteredAt !== null && fit > t.minFit && this.next.sum === 0) {
      const due = this.played / this.pace;
      if (due >= 1 ? gap < 0.6 * this.pace : due > 0.85 && onset) {
        this.#index = here + 1;
        this.enteredAt = time;
        this.played = due >= 1 ? Math.min(this.played - this.pace, 0.3 * this.pace) : 0;
        return { index: this.#index, moved: true, hearing, confidence: clamp((fit - 0.5) * 2, 0, 1) };
      }
    }
    return { index: here, moved: false, hearing, confidence: clamp((fit - 0.5) * 2, 0, 1) };
  }

  #move(to, time, s, fit) {
    const entries = to - this.runFrom;
    if (this.runClean && to === this.#nextRun()) {
      const each = (time - this.runAt) / entries;
      if (each > 0.35 && each < 4 * this.pace) {
        this.paces.push(clamp(each, 0.4, 12));
        // The guess we started with leaves after the first two real values.
        if (this.paces.length > 6 || this.paces.length === 3) this.paces.shift();
        this.pace = median(this.paces);
      }
    }
    const onsetAt = this.onsetAt;
    this.#arrive(to, time, true);
    this.smooth = s;
    this.known = true;
    this.onsetAt = onsetAt;
    return { index: to, moved: true, hearing: true, confidence: clamp((fit - 0.5) * 2, 0, 1) };
  }

  // Which chord of the song is this, wherever we are? Once the last three
  // chords he played appear in that order in the song, his place is found.
  #listen(s, time, dt) {
    const t = this.#t;
    let best = null;
    let second = 0;
    for (const c of this.#keys) {
      const f = dot(s, c.tpl);
      if (!best || f > best.f) { second = best?.f ?? 0; best = { c, f }; } else second = Math.max(second, f);
    }
    const sure = best && best.f > t.minFit && best.f - second > t.clear ? best.c.key : null;
    const h = (this.hearingNow ??= { key: null, for: 0 });
    if (sure === h.key) h.for += dt;
    else Object.assign(h, { key: sure, for: 0 });
    if (!sure || h.for < t.heardFor || this.heard.at(-1) === sure) return null;
    this.heard = [...this.heard, sure].slice(-3);
    if (this.heard.length < 3) return null;

    const here = this.#runs.findLastIndex((r) => r.first <= this.#index);
    if (this.#runs[here].key === sure) return null; // already where he is
    const fits = (j) => this.heard.every((k, n) => this.#runs[j + n]?.key === k);
    let to = null;
    for (let d = 0; d <= Math.max(t.ahead, t.behind) && to === null; d++) {
      if (d <= t.ahead && fits(here - 1 + d)) to = here + 1 + d;
      else if (d && d <= t.behind && fits(here - 1 - d)) to = here + 1 - d;
    }
    if (to === null || to === here || !this.#runs[to]) return null;
    this.heard = [];
    return this.#runs[to].first;
  }

  #nextRun() {
    let i = this.#index + 1;
    while (i < this.#chords.length && this.#chords[i].key === this.#chords[this.#index].key) i++;
    return i;
  }

  // Noise gate. The floor drops at once and climbs on sound that is not chord
  // like. Once chords have been heard, singing cannot push it above them.
  #gate(level, tonal, dt) {
    if (this.floor === null) this.floor = Math.min(level, 0.004);
    this.tonal += (tonal - this.tonal) * (1 - Math.exp(-dt / 0.3));
    if (level < this.floor) this.floor += (level - this.floor) * Math.min(1, dt / 0.15);
    else if (this.tonal < 0.72) this.floor += (level - this.floor) * (1 - Math.exp(-dt / 1.5));
    this.floor = Math.max(this.floor, 0.0002);
    this.peak *= Math.exp(-dt / 20);
    if (this.tonal > 0.8) this.peak = Math.max(this.peak, level);
    const cap = this.peak > 0.002 ? 0.2 * this.peak : Infinity;
    return level > Math.max(0.0012, Math.min(2.2 * this.floor, cap), 0.04 * this.peak);
  }

  // A strum shows up as a rise in level over the lowest recent value.
  #onset(level, time) {
    this.low = Math.min(this.low * 1.01, level);
    if (level > 1.12 * this.low && level > (this.prev ?? 0)) {
      const fresh = time - this.onsetAt > 0.12;
      this.onsetAt = time;
      this.prev = level;
      this.low = level;
      return fresh;
    }
    this.prev = level;
    return false;
  }
}

// How much better b fits than a, scaled so that near twins such as Cmaj7 and
// Em are not held to the same raw distance as unrelated chords.
function lead(b, a, fitB, fitA) {
  return (fitB - fitA) / Math.sqrt(Math.max(0.05, 1 - dot(a.tpl, b.tpl)));
}

// Leaky evidence counter. True when there is enough of it for long enough.
function gather(e, win, dt, time, need, hold) {
  if (win > 0) {
    if (e.since === null) e.since = time;
    e.sum += win * dt;
  } else {
    e.sum = Math.max(0, e.sum + 2 * win * dt);
    if (e.sum === 0) e.since = null;
  }
  return e.sum >= need && e.since !== null && time - e.since >= hold && win > 0;
}
