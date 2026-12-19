// Plays through a song: by ear (follow) or by the clock (auto). No interface.
// It reports through callbacks: onMove(place), onState(), onStrum(slot),
// onBeat({ count, beat, accent }) and onPass(pass) when a loop starts again.
// Both can start with a count-in: one bar of beats before the first chord.
import * as M from './music.js';
import { Mic, rms, chroma } from './audio.js';
import { Follower } from './follow.js';

const LOST_AFTER = 8; // seconds of playing something else
const FRAME = 66; // ms between two listens

export class Player {
  place = 0;
  mode = 'idle'; // idle, asking, follow or auto
  lost = false;
  paused = false; // he scrolls by hand
  hearing = false;
  counting = 0; // the count-in beat on show, 1 to 4, or 0
  loop = null; // { from, to }: Auto-scroll plays these events again and again
  pass = 1;
  hushUntil = 0; // seconds: Follow me does not listen until then (a click just sounded)
  #mic = new Mic();
  #run = 0;

  constructor({ events, tempo, capo, speed, perBar = 4, onMove, onState, onStrum, onBeat = () => {}, onPass = () => {} }) {
    Object.assign(this, { events, beat: 60 / tempo, capo, speed, perBar, onMove, onState, onStrum, onBeat, onPass });
    this.groups = this.#group();
    // Where each event starts, in beats from the top: the click knows beat 1 of a bar.
    let at = 0;
    this.starts = events.map((e) => { const here = at; at += e.beats ?? perBar; return here; });
  }

  get playing() { return this.mode === 'follow' || this.mode === 'auto'; }

  // The first chord after i that sounds different. Skips D Dsus4 D, and D
  // again on the next line. A stretch without guitar counts as a change.
  nextChange(i = this.place) {
    return this.events.findIndex((e, k) => k > i && (e.rest || this.events[k - 1].rest || this.groups.some((g) => g.first === k)));
  }
  // The chord to name at i: the first one of its group.
  mainAt(i) {
    const e = this.events[i];
    return e.rest ? e : this.events.find((x) => x.group === e.group);
  }

  goTo(i) {
    this.place = Math.min(this.events.length - 1, Math.max(0, i));
    this.lost = this.paused = false;
    this.clock = 0;
    if (this.follower) this.#rejoin();
    this.onState();
    this.onMove();
  }
  pause(on) {
    if (this.paused === on) return;
    this.paused = on;
    this.onState();
    if (!on) this.onMove();
  }

  // Everything stops: the clock, the count-in, the microphone. The place stays.
  stop() {
    this.#run++;
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    this.#mic.onended = null;
    this.#mic.stop();
    this.follower = null;
    this.lost = this.paused = this.hearing = false;
    this.counting = 0;
    this.loop = null;
    this.pass = 1;
    if (this.place >= this.events.length - 1) this.place = 0;
    this.mode = 'idle';
    this.onState();
  }

  // One bar of beats, then done(). Each beat is reported, beat 1 accented.
  #countIn(secondsPerBeat, run, done) {
    const start = performance.now();
    const step = (t) => {
      if (run !== this.#run) return;
      const k = Math.floor((t - start) / 1000 / secondsPerBeat());
      if (k >= this.perBar) { this.counting = 0; done(); return; }
      if (k + 1 !== this.counting) {
        this.counting = k + 1;
        this.onBeat({ count: this.counting, accent: k === 0 });
        this.onState();
      }
      this.frame = requestAnimationFrame(step);
    };
    step(start);
  }

  // countIn: one bar first. loop: { from, to }, played again until he stops.
  auto({ countIn = false, loop = null } = {}) {
    if (!this.events.length || this.mode !== 'idle') return;
    this.mode = 'auto';
    this.loop = loop;
    this.pass = 1;
    if (loop) this.place = loop.from;
    this.clock = 0;
    const run = ++this.#run;
    this.onState();
    this.onMove();
    const go = () => {
      let last = performance.now();
      let slot = '';
      let beat = -1;
      this.onState();
      const tick = (t) => {
        if (run !== this.#run) return;
        const dt = Math.min(0.2, Math.max(0, (t - last) / 1000));
        last = t;
        if (!this.paused) {
          this.clock += (dt * this.speed()) / this.beat;
          const { beats } = this.events[this.place];
          if (this.clock >= beats) {
            if (this.loop && this.place >= this.loop.to) {
              this.clock -= beats;
              this.place = this.loop.from;
              this.pass++;
              beat = -1;
              this.onPass(this.pass);
              this.onMove();
            } else if (this.place >= this.events.length - 1) { this.stop(); return; }
            else {
              this.clock -= beats;
              this.place++;
              this.onMove();
            }
          }
          const k = Math.floor(this.clock * 2);
          if (slot !== `${this.place}.${k}`) { slot = `${this.place}.${k}`; this.onStrum(k); }
          const b = Math.floor(this.starts[this.place] + this.clock + 1e-9);
          if (b !== beat) { beat = b; this.onBeat({ beat: b, accent: b % this.perBar === 0 }); }
        }
        this.frame = requestAnimationFrame(tick);
      };
      tick(last);
    };
    if (countIn) this.#countIn(() => this.beat / this.speed(), run, go);
    else go();
  }

  // Call straight from a tap. Throws an error with a .code when the mic fails.
  // countIn: one bar at the song's tempo once the microphone is on, then it listens.
  async follow({ countIn = false } = {}) {
    if (!this.events.length || this.mode !== 'idle') return;
    const run = ++this.#run;
    const opening = this.#mic.start(); // before any await, for iPhone
    this.mode = 'asking';
    this.onState();
    try { await opening; } catch (err) {
      if (run !== this.#run) return;
      this.mode = 'idle';
      throw err;
    }
    if (run !== this.#run) return;
    this.#mic.onended = () => this.stop();
    if (countIn) {
      this.mode = 'follow';
      this.onState();
      this.onMove();
      await new Promise((done) => this.#countIn(() => this.beat, run, done));
      if (run !== this.#run) return;
    }
    const average = (this.groups.reduce((a, g) => a + g.beats, 0) / this.groups.length) * this.beat;
    this.follower = new Follower({ chords: this.groups, secondsPerChord: Math.min(8, Math.max(0.6, average)) });
    this.tempos = [this.beat];
    this.mode = 'follow';
    this.#rejoin();
    this.onState();
    this.onMove();
    // The beat at the song's tempo, for the click; he sets the pace, the click keeps time.
    const from = performance.now();
    let beat = -1;
    const tick = (t) => {
      if (run !== this.#run) return;
      const b = Math.floor((t - from) / 1000 / this.beat);
      if (b !== beat) { beat = b; this.onBeat({ beat: b, accent: b % this.perBar === 0 }); }
      this.frame = requestAnimationFrame(tick);
    };
    tick(from);
    let last = performance.now() / 1000;
    this.timer = setInterval(() => {
      const now = performance.now() / 1000;
      this.#listen(now, Math.min(0.3, now - last));
      last = now;
    }, FRAME);
  }

  // The click just sounded: skip what the microphone hears for a moment.
  hush(seconds) { this.hushUntil = performance.now() / 1000 + seconds; }

  #listen(time, dt) {
    if (time < this.hushUntil) return;
    const buf = this.#mic.read(8192);
    const r = this.follower.push({ chroma: chroma(buf, this.#mic.sampleRate), level: rms(buf), time });
    const was = `${this.hearing}${this.lost}`;
    this.hearing = r.hearing;
    if (r.hearing) this.heard += dt;
    if (r.hearing && r.confidence < 0.3) this.off += dt;
    if (r.moved || r.confidence > 0.45) this.off = 0;
    this.lost = this.off > LOST_AFTER;
    if (was !== `${this.hearing}${this.lost}`) this.onState();
    if (r.moved) this.#arrive(r.index);
    else if (r.hearing) this.#keepTime(this.groups[r.index]);
  }

  // The ear says: new chord. One heard from start to end teaches his tempo.
  #arrive(index) {
    const done = this.groups[index - 1];
    if (done && this.from === done.first && this.heard > 0.5) {
      const each = this.heard / done.beats;
      if (each > this.beat * 0.6 && each < this.beat * 3) this.tempos = [...this.tempos, each].slice(-5);
    }
    this.heard = 0;
    this.place = this.from = this.groups[index].first;
    this.onMove();
  }

  // Within one sounding chord the ear cannot tell, so his tempo takes over.
  #keepTime(group) {
    const tempo = [...this.tempos].sort((a, b) => a - b)[this.tempos.length >> 1];
    const end = group.first + group.events.length - 1;
    const length = (e) => (e.rest ? 0 : e.beats);
    let i = this.from;
    let left = this.heard / tempo;
    while (i < end && left >= length(this.events[i])) left -= length(this.events[i++]);
    if (i > this.place) { this.place = i; this.onMove(); }
  }

  #rejoin() {
    this.follower.jump(this.groups.findLastIndex((g) => g.first <= this.place));
    this.heard = this.off = 0;
    this.from = this.place;
  }

  // One entry for everything that sounds like the same chord in a row.
  #group() {
    const runs = [];
    this.events.forEach((e, i) => {
      if (runs.at(-1)?.group === e.group) runs.at(-1).events.push(e);
      else runs.push({ group: e.group, first: i, events: [e] });
    });
    const groups = [];
    for (const g of runs) {
      const main = g.events.find((e) => !e.rest && !/sus|add/.test(e.name)) ?? g.events[0];
      const c = M.parseChord(M.transposeChord(main.name, this.capo));
      const pcs = M.chordPcs(c).sort((a, b) => a - b);
      const last = groups.at(-1);
      if (last?.id === pcs.join()) last.events.push(...g.events);
      else groups.push({ ...g, pcs, root: c.root, id: pcs.join() });
    }
    for (const g of groups) g.beats = g.events.reduce((a, e) => a + (e.rest ? 0 : e.beats), 0);
    return groups;
  }
}
