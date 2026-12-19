// Microphone input, pitch detection and chroma. No dependencies.

// ---------------------------------------------------------------- FFT

const plans = new Map();

function plan(n) {
  let p = plans.get(n);
  if (p) return p;
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const rev = new Uint32Array(n);
  for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
  p = { cos, sin, rev, re: new Float64Array(n), im: new Float64Array(n) };
  plans.set(n, p);
  return p;
}

// In place radix 2 transform of the plan's own re/im buffers.
function fft(p) {
  const { cos, sin, rev, re, im } = p;
  const n = re.length;
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size >> 1;
    const step = n / size;
    for (let s = 0; s < n; s += size) {
      for (let k = 0, t = 0; k < half; k++, t += step) {
        const a = s + k;
        const b = a + half;
        const xr = re[b] * cos[t] + im[b] * sin[t];
        const xi = im[b] * cos[t] - re[b] * sin[t];
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
      }
    }
  }
}

function pow2(n) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

// ---------------------------------------------------------------- level

export function rms(buf) {
  if (!buf.length) return 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

// ---------------------------------------------------------------- pitch

// McLeod pitch method. Feed it 4096 samples or more for the low strings.
export function detectPitch(buf, sampleRate, { min = 60, max = 1000 } = {}) {
  const n = buf.length;
  const maxLag = Math.min(Math.ceil(sampleRate / min) + 2, n >> 1);
  const minLag = Math.max(2, Math.floor(sampleRate / max));
  if (maxLag <= minLag + 2) return null;

  let mean = 0;
  for (let i = 0; i < n; i++) mean += buf[i];
  mean /= n;

  const p = plan(pow2(n + maxLag + 1));
  const { re, im } = p;
  const size = re.length;
  re.fill(0);
  im.fill(0);
  const x = new Float64Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    x[i] = re[i] = buf[i] - mean;
    energy += x[i] * x[i];
  }
  if (Math.sqrt(energy / n) < 1e-4) return null;

  fft(p);
  const power = new Float64Array(size / 2 + 1);
  for (let i = 0; i < size; i++) {
    const e = re[i] * re[i] + im[i] * im[i];
    if (i <= size / 2) power[i] = e;
    re[i] = e;
    im[i] = 0;
  }
  fft(p); // the power spectrum is even, so forward equals inverse up to scale

  const nsdf = new Float64Array(maxLag + 1);
  let m = 2 * energy;
  for (let lag = 0; lag <= maxLag; lag++) {
    if (lag) m -= x[lag - 1] * x[lag - 1] + x[n - lag] * x[n - lag];
    nsdf[lag] = m > 0 ? (2 * re[lag]) / size / m : 0;
  }

  // Highest point of every positive lobe after the first zero crossing.
  const peaks = [];
  let lag = 1;
  while (lag < maxLag && nsdf[lag] > 0) lag++;
  while (lag < maxLag) {
    while (lag < maxLag && nsdf[lag] <= 0) lag++;
    let best = -1;
    while (lag < maxLag && nsdf[lag] > 0) {
      if (nsdf[lag] >= nsdf[lag - 1] && nsdf[lag] > nsdf[lag + 1] && (best < 0 || nsdf[lag] > nsdf[best])) best = lag;
      lag++;
    }
    if (best >= minLag) peaks.push(vertex(nsdf, best));
  }
  if (!peaks.length) return null;

  let top = 0;
  for (const q of peaks) top = Math.max(top, q.y);
  if (top < 0.8) return null; // mostly noise, a guess would make a tuner jump
  let k = peaks.findIndex((q) => q.y >= 0.88 * top);

  // A weak fundamental makes half the period look nearly as good as the whole
  // period. If a longer lag is at least as good and there are real partials at
  // odd multiples of its frequency, the longer period is the true one.
  for (let j = k + 1; j < peaks.length; j++) {
    const ratio = peaks[j].x / peaks[k].x;
    const mult = Math.round(ratio);
    if (mult > 3 || Math.abs(ratio - mult) > 0.03 * mult) continue;
    if (peaks[j].y > peaks[k].y + 0.004 && hasOwnPartials(power, sampleRate / size, sampleRate / peaks[j].x, mult)) {
      k = j;
      break;
    }
  }

  // Measuring across several periods divides the interpolation error.
  let period = peaks[k].x;
  const clarity = Math.min(1, peaks[k].y);
  for (let mult = 2; mult * period < maxLag - 2; mult++) {
    let at = Math.round(mult * period);
    const reach = Math.max(1, Math.round(period * 0.04));
    for (let i = at - reach; i <= at + reach; i++) if (i < maxLag && nsdf[i] > nsdf[at]) at = i;
    if (at >= maxLag - 1 || nsdf[at] < 0.9 * clarity) break;
    const q = vertex(nsdf, at);
    if (Math.abs(q.x / mult / period - 1) > 0.004) break;
    period = q.x / mult;
  }

  const freq = sampleRate / period;
  return freq >= min && freq <= max ? { freq, clarity } : null;
}

function vertex(a, i) {
  const l = a[i - 1];
  const c = a[i];
  const r = a[i + 1];
  const d = l - 2 * c + r;
  const s = d < 0 ? (0.5 * (l - r)) / d : 0;
  return { x: i + s, y: c - 0.25 * (l - r) * s };
}

// Is there energy at multiples of f that are not multiples of mult * f?
function hasOwnPartials(power, hz, f, mult) {
  const at = (freq, w) => {
    const c = Math.round(freq / hz);
    let v = 0;
    for (let i = Math.max(0, c - w); i <= Math.min(power.length - 1, c + w); i++) v = Math.max(v, power[i]);
    return v;
  };
  const w = Math.max(1, Math.round((0.06 * f) / hz));
  let own = 0;
  let between = 0;
  for (let h = 1; h <= 7; h++) {
    if (h % mult) own += at(h * f, w);
    between += at((h + 0.5) * f, w);
  }
  return own > 4 * between;
}

// ---------------------------------------------------------------- chroma

const LOW = 75;
const HIGH = 1400;
const windows = new Map();

function hann(n) {
  let w = windows.get(n);
  if (!w) {
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    windows.set(n, w);
  }
  return w;
}

// Pitch class profile, index 0 = C, strongest class = 1, all zero when there is
// nothing tonal. 8192 samples is the intended size.
export function chroma(buf, sampleRate) {
  const out = new Float32Array(12);
  const n = buf.length;
  if (n < 1024) return out;
  const p = plan(pow2(n));
  const { re, im } = p;
  const w = hann(n);
  re.fill(0);
  im.fill(0);
  for (let i = 0; i < n; i++) re[i] = buf[i] * w[i];
  fft(p);

  const hz = sampleRate / re.length;
  const lo = Math.max(2, Math.floor(LOW / hz));
  const hi = Math.min(re.length / 2 - 2, Math.ceil(HIGH / hz));
  const mag = new Float64Array(hi + 2);
  let loudest = 0;
  for (let i = lo - 1; i <= hi + 1; i++) {
    mag[i] = Math.hypot(re[i], im[i]);
    if (mag[i] > loudest) loudest = mag[i];
  }
  if (loudest < n * 1e-6) return out;

  const peaks = [];
  const band = Math.max(8, Math.round(200 / hz));
  for (let b = lo; b <= hi; b += band) {
    const end = Math.min(hi + 1, b + band);
    const sorted = mag.slice(b, end).sort();
    const floor = Math.max(sorted[Math.floor(sorted.length * 0.3)] * 3, loudest * 0.01);
    for (let i = b; i < end; i++) {
      if (mag[i] < floor || mag[i] < mag[i - 1] || mag[i] <= mag[i + 1]) continue;
      const l = Math.log(mag[i - 1] + 1e-12);
      const c = Math.log(mag[i] + 1e-12);
      const r = Math.log(mag[i + 1] + 1e-12);
      const s = (0.5 * (l - r)) / (l - 2 * c + r);
      peaks.push({ f: (i + s) * hz, a: mag[i], own: mag[i] });
    }
  }

  // Odd harmonics land on other pitch classes. Take off what the
  // lower note probably contributed.
  for (let i = 0; i < peaks.length; i++) {
    const base = peaks[i];
    for (let j = i + 1; j < peaks.length; j++) {
      const ratio = peaks[j].f / base.f;
      if (ratio > 7.2) break;
      const h = Math.round(ratio);
      if ((h === 3 || h >= 5) && Math.abs(ratio / h - 1) < 0.012) {
        peaks[j].own -= base.own * (h === 3 ? 0.7 : 0.45);
      }
    }
    if (base.own < 0.15 * base.a) base.own = 0.15 * base.a;
  }

  for (const q of peaks) {
    const midi = 69 + 12 * Math.log2(q.f / 440);
    const near = Math.round(midi);
    const off = Math.abs(midi - near);
    // Flat up to 35 cents, then fading to a half on the quarter tone.
    const inTune = off < 0.35 ? 1 : 1 - (off - 0.35) / 0.3;
    const range = q.f < 110 ? 0.7 : q.f < 500 ? 1 : Math.sqrt(500 / q.f);
    const v = Math.pow(q.own / loudest, 0.6) * range;
    out[((near % 12) + 12) % 12] += v * inTune;
    if (inTune < 1) out[(((midi > near ? near + 1 : near - 1) % 12) + 12) % 12] += v * (1 - inTune);
  }
  let top = 0;
  for (const v of out) top = Math.max(top, v);
  if (top > 0) for (let i = 0; i < 12; i++) out[i] /= top;
  return out;
}

// ---------------------------------------------------------------- microphone

function micError(code, message, cause) {
  const e = new Error(message);
  e.code = code;
  if (cause) e.cause = cause;
  return e;
}

const CODES = {
  NotAllowedError: 'denied',
  PermissionDeniedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'missing',
  DevicesNotFoundError: 'missing',
  OverconstrainedError: 'missing',
};

export class Mic {
  // Set to a function. Called once with 'ended' or 'interrupted' when the
  // microphone goes away by itself. Everything is released by then, so the UI
  // only has to offer a tap that calls start() again.
  onended = null;

  #ctx = null;
  #stream = null;
  #source = null;
  #analyser = null;
  #scratch = null;
  #starting = null;
  #run = 0;
  #muteTimer = 0;

  get sampleRate() {
    return this.#ctx ? this.#ctx.sampleRate : 48000;
  }

  // Call directly from a tap handler, with no await before it.
  start() {
    if (this.#starting) return this.#starting;
    if (this.#analyser) return Promise.resolve();
    const job = this.#open().finally(() => {
      if (this.#starting === job) this.#starting = null;
    });
    this.#starting = job;
    return job;
  }

  async #open() {
    const run = ++this.#run;
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    const media = globalThis.navigator?.mediaDevices;
    if (!Ctx || !media?.getUserMedia) {
      throw micError('unsupported', 'This browser cannot use the microphone here.');
    }
    let ctx;
    let stream;
    try {
      // Both happen before the first await, so iOS still counts the tap.
      ctx = this.#ctx = new Ctx();
      const resumed = ctx.resume();
      resumed?.catch(() => {});
      stream = await media.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        video: false,
      });
      if (run !== this.#run) throw micError('failed', 'Stopped before the microphone was ready.');
      this.#stream = stream;
      // iOS can suspend the context while the permission dialog is open.
      if (ctx.state !== 'running') {
        await Promise.race([ctx.resume(), new Promise((ok) => setTimeout(ok, 1500))]);
      }
      if (run !== this.#run) throw micError('failed', 'Stopped before the microphone was ready.');
      if (ctx.state !== 'running') throw micError('failed', 'Audio did not start. Tap again.');
      this.#source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 16384;
      analyser.smoothingTimeConstant = 0;
      this.#source.connect(analyser);
      this.#analyser = analyser;
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop());
      if (run === this.#run) this.stop();
      else ctx?.close?.().catch(() => {});
      if (err?.code && typeof err.code === 'string') throw err;
      throw micError(CODES[err?.name] || 'failed', err?.message || 'The microphone did not start.', err);
    }

    const gone = (why) => {
      if (run !== this.#run) return;
      this.stop();
      this.onended?.(why);
    };
    const track = stream.getAudioTracks()[0];
    track.addEventListener('ended', () => gone('ended'));
    // iOS mutes the track for a call or Siri. Short mutes are harmless.
    track.addEventListener('mute', () => {
      clearTimeout(this.#muteTimer);
      if (run === this.#run) this.#muteTimer = setTimeout(() => track.muted && gone('interrupted'), 1500);
    });
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'running' || run !== this.#run) return;
      // Try to recover alone first. Outside a tap this may be refused.
      ctx.resume()?.catch(() => {});
      setTimeout(() => ctx.state !== 'running' && gone('interrupted'), 1000);
    });
  }

  stop() {
    this.#run++;
    this.#starting = null;
    clearTimeout(this.#muteTimer);
    this.#source?.disconnect();
    this.#stream?.getTracks().forEach((t) => t.stop());
    const ctx = this.#ctx;
    this.#ctx = this.#stream = this.#source = this.#analyser = null;
    if (ctx && ctx.state !== 'closed') ctx.close()?.catch(() => {});
  }

  // The latest `size` samples, newest last. Zeros when not running. Max 32768.
  read(size) {
    const a = this.#analyser;
    if (!a) return new Float32Array(size);
    if (size > a.fftSize) a.fftSize = Math.min(32768, pow2(size));
    if (this.#scratch?.length !== a.fftSize) this.#scratch = new Float32Array(a.fftSize);
    // A short array would get the oldest samples, so read all and cut the tail.
    a.getFloatTimeDomainData(this.#scratch);
    return this.#scratch.slice(-size);
  }
}

// ---------------------------------------------------------------- spectrum

// Strength of every frequency up to `max` hertz. `hz` is the width of one step.
export function spectrum(buf, sampleRate, max) {
  const n = buf.length;
  const p = plan(pow2(n));
  const w = hann(n);
  p.re.fill(0);
  p.im.fill(0);
  for (let i = 0; i < n; i++) p.re[i] = buf[i] * w[i];
  fft(p);
  const hz = sampleRate / p.re.length;
  return { hz, values: Float64Array.from({ length: Math.ceil(max / hz) }, (_, i) => Math.hypot(p.re[i], p.im[i])) };
}

// ---------------------------------------------------------------- click

// The beat as a short tick, beat 1 of a bar higher. wake() must be called from
// a tap (iPhone only starts sound there); sleep() when playing stops.
// Its pitch and all its overtones sit above HIGH, so Follow me's chord hearing
// does not take it for a note; frames just after a click are skipped as well.
export const CLICK_HZ = { accent: 2637, beat: 2093 }; // E7 and C7, both over HIGH
export const CLICK_QUIET = 0.08; // seconds of listening skipped after a click

export class Click {
  #ctx = null;

  wake() {
    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return;
    if (!this.#ctx || this.#ctx.state === 'closed') this.#ctx = new Ctx();
    this.#ctx.resume()?.catch(() => {});
  }

  tick(accent = false) {
    const ctx = this.#ctx;
    if (!ctx || ctx.state === 'closed') return;
    const t = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = accent ? CLICK_HZ.accent : CLICK_HZ.beat;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.2, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.03);
  }

  sleep() { if (this.#ctx?.state === 'running') this.#ctx.suspend()?.catch(() => {}); }

  close() {
    const ctx = this.#ctx;
    this.#ctx = null;
    if (ctx && ctx.state !== 'closed') ctx.close()?.catch(() => {});
  }
}
