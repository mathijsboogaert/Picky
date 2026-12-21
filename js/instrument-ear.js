// Tells a guitar from a ukulele by one strum of the open strings.
// A guitar has three strings (82, 110 and 147 Hz) below the lowest note of any
// ukulele. A low G ukulele gives itself away at 196 Hz. No DOM, no microphone.
import { rms, spectrum } from './audio.js';

const GUITAR_ONLY = [68, 168];
const LOW_G = [174, 212];
const STRINGS = [174, 480]; // the open strings both can have
const MAX = 520;
const SETTLE = 0.2; // seconds after the attack before listening
const LISTEN = 0.5; // seconds to listen
// clear: times stronger than its surroundings, so a tone and not noise.
// low, share: at least this part of the strongest tone.
const RULES = { clear: 4, low: 0.07, share: 0.08 };

const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const within = ([from, to]) => (f) => f >= from && f <= to;

// Frequencies that really ring, lowest first.
function tones(values, hz, rules) {
  const loudest = Math.max(...values.slice(Math.round(GUITAR_ONLY[0] / hz)));
  const reach = Math.round(45 / hz);
  const found = [];
  for (let i = Math.round(GUITAR_ONLY[0] / hz); i < values.length - 1; i++) {
    const v = values[i];
    if (v < values[i - 1] || v < values[i + 1] || v < loudest * (i * hz < LOW_G[0] ? rules.low : rules.share)) continue;
    if (v > rules.clear * median(values.slice(Math.max(1, i - reach), i + reach))) found.push(i * hz);
  }
  return found;
}

export class InstrumentEar {
  #floor = null;
  #room = null; // what the room sounds like without playing
  #since = null;
  #sum = null;
  #frames = 0;

  constructor(rules = {}) { this.rules = { ...RULES, ...rules }; }

  // Feed it 8192 samples about 15 times per second. Returns null while waiting,
  // { single: true } when only one string was played, or
  // { instrument: 'guitar' | 'ukulele', lowG }.
  push(buf, sampleRate, dt) {
    const level = rms(buf.subarray(buf.length >> 1));
    this.#floor ??= Math.min(level, 0.003);
    const { hz, values } = spectrum(buf, sampleRate, MAX);
    if (this.#since === null) {
      if (level > Math.max(0.004, this.#floor * 4)) { this.#since = 0; this.#sum = null; this.#frames = 0; return null; }
      this.#floor += (level - this.#floor) * 0.1;
      this.#room = this.#room ? this.#room.map((v, i) => v + (values[i] - v) * 0.15) : values;
      return null;
    }
    this.#since += dt;
    if (this.#since < SETTLE) return null;
    this.#sum = this.#sum ? this.#sum.map((v, i) => v + values[i]) : values;
    this.#frames++;
    if (this.#since < SETTLE + LISTEN) return null;
    this.#since = null;
    this.#floor = level;
    const heard = tones(this.#sum.map((v, i) => Math.max(0, v / this.#frames - 1.5 * (this.#room?.[i] ?? 0))), hz, this.rules);
    if (heard.some(within(GUITAR_ONLY))) return { instrument: 'guitar', lowG: false };
    const strings = heard.filter(within(STRINGS));
    if (strings.length < 3) return strings.length ? { single: true } : null;
    return { instrument: 'ukulele', lowG: strings.some(within(LOW_G)) };
  }
}
