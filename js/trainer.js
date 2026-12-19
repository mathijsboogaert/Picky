// The chord change trainer: one minute of switching between two chords, the
// microphone counting the changes. No interface; it reports through onState()
// and onBeat({ count, accent }) during its count-in.
import * as M from './music.js';
import { Mic, rms, chroma } from './audio.js';
import { Follower } from './follow.js';

const MINUTE = 60; // seconds
const FRAME = 66; // ms between two listens

// Counts changes between a and b from what the microphone hears: the follow
// matcher on a song that is only a and b, again and again.
export class ChangeCounter {
  constructor(a, b, capo = 0) {
    const entry = (name) => {
      const c = M.parseChord(M.transposeChord(name, capo));
      return { pcs: M.chordPcs(c), root: c.root };
    };
    const pair = [entry(a), entry(b)];
    this.follower = new Follower({ chords: Array.from({ length: 400 }, (_, i) => pair[i % 2]), secondsPerChord: 1.5 });
  }
  get count() { return this.follower.index; }
  push(frame) { return this.follower.push(frame); }
}

export class Trainer {
  phase = 'idle'; // idle, asking, count, run or done
  left = MINUTE; // seconds to go
  changes = 0;
  counting = 0; // the count-in beat on show, or 0
  blocked = null; // why the microphone did not start: he counts himself
  #mic;
  #run = 0;

  // mic: a stand-in for tests; perBar and beat (seconds) time the count-in.
  constructor({ a, b, capo = 0, beat = 0.6, perBar = 4, countIn = true, mic = new Mic(), onState = () => {}, onBeat = () => {} }) {
    Object.assign(this, { a, b, capo, beat, perBar, countIn, onState, onBeat });
    this.#mic = mic;
  }

  get busy() { return this.phase === 'asking' || this.phase === 'count' || this.phase === 'run'; }

  // Call straight from the tap: the microphone has to start there on iPhone.
  async start() {
    if (this.busy) return;
    const run = ++this.#run;
    this.changes = 0;
    this.left = MINUTE;
    this.blocked = null;
    const opening = this.#mic.start();
    this.phase = 'asking';
    this.onState();
    try { await opening; } catch (err) { this.blocked = err?.code ?? 'failed'; }
    if (run !== this.#run) return;
    this.#mic.onended = () => { if (run === this.#run && this.phase === 'run') { this.blocked = 'failed'; this.#mic.stop(); } };
    if (this.countIn) await this.#count(run);
    if (run !== this.#run) return;
    this.#minute(run);
  }

  // One bar of beats, shown in the timer's place.
  #count(run) {
    this.phase = 'count';
    return new Promise((done) => {
      const start = performance.now();
      const step = (t) => {
        if (run !== this.#run) return;
        const k = Math.floor((t - start) / 1000 / this.beat);
        if (k >= this.perBar) { this.counting = 0; done(); return; }
        if (k + 1 !== this.counting) {
          this.counting = k + 1;
          this.onBeat({ count: this.counting, accent: k === 0 });
          this.onState();
        }
        this.frame = requestAnimationFrame(step);
      };
      step(start);
    });
  }

  #minute(run) {
    this.phase = 'run';
    const counter = this.blocked ? null : new ChangeCounter(this.a, this.b, this.capo);
    const start = performance.now();
    this.onState();
    this.timer = setInterval(() => {
      if (run !== this.#run) return;
      const now = performance.now();
      const gone = (now - start) / 1000;
      if (counter && !this.blocked) {
        const buf = this.#mic.read(8192);
        counter.push({ chroma: chroma(buf, this.#mic.sampleRate), level: rms(buf), time: now / 1000 });
        this.changes = counter.count;
      }
      const left = Math.max(0, Math.ceil(MINUTE - gone));
      const changed = left !== this.left;
      this.left = left;
      if (gone >= MINUTE) { this.#end(); this.phase = 'done'; this.onState(); return; }
      if (changed || counter) this.onState();
    }, FRAME);
  }

  #end() {
    this.#run++;
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    this.#mic.onended = null;
    this.#mic.stop();
    this.counting = 0;
  }

  // Stop: everything ends, no result.
  stop() {
    const was = this.phase;
    this.#end();
    this.phase = 'idle';
    this.left = MINUTE;
    if (was !== 'idle') this.onState();
  }
}
