import test from 'node:test';
import assert from 'node:assert/strict';
import { rms, detectPitch, chroma, Mic } from '../js/audio.js';
import { rng, pluck, pink, scaleTo, hz, voicing, perform, entry } from './synth.js';

const cents = (a, b) => 1200 * Math.log2(a / b);
const STRINGS = { 'drop D': 38, E2: 40, A2: 45, D3: 50, G3: 55, B3: 59, E4: 64, C4: 60, G4: 67, A4: 69 };

test('rms', () => {
  assert.equal(rms(new Float32Array(10)), 0);
  assert.ok(Math.abs(rms(new Float32Array([1, -1, 1, -1])) - 1) < 1e-9);
});

// Exact harmonic tones: within 2 cents, also with a nearly absent fundamental.
for (const sr of [44100, 48000]) {
  for (const fund of [1, 0.05, 0.01]) {
    test(`pitch within 2 cents, ${sr} Hz, fundamental x${fund}`, () => {
      const r = rng(7);
      let worst = 0;
      for (const [name, midi] of Object.entries(STRINGS)) {
        for (let k = 0; k < 12; k++) {
          const f = hz(midi, (r() - 0.5) * 80);
          const ph = Array.from({ length: 9 }, () => r() * 6.28);
          const buf = new Float32Array(4096);
          for (let i = 0; i < buf.length; i++) {
            for (let h = 1; h < 9; h++) buf[i] += ((h === 1 ? fund : 1 / h) * Math.exp((-2 * h * i) / sr) * Math.sin((2 * Math.PI * f * h * i) / sr + ph[h]));
          }
          scaleTo(buf, 0.05);
          const noise = scaleTo(pink(4096, r), 0.0005);
          const p = detectPitch(buf.map((v, i) => v + noise[i]), sr);
          assert.ok(p, `${name}: nothing found`);
          const c = cents(p.freq, f);
          assert.ok(Math.abs(c) < 2, `${name} ${f.toFixed(2)} Hz off by ${c.toFixed(2)} cents`);
          worst = Math.max(worst, Math.abs(c));
        }
      }
      console.log(`  worst error ${worst.toFixed(2)} cents`);
    });
  }
}

test('pitch of decaying plucked strings: no octave errors', () => {
  const r = rng(99);
  const errors = [];
  let wrong = 0, silent = 0, n = 0;
  for (const sr of [44100, 48000]) {
    for (const midi of Object.values(STRINGS)) {
      for (let k = 0; k < 10; k++) {
        const f = hz(midi, (r() - 0.5) * 80);
        const y = scaleTo(pluck(f, sr, 2.2, r, { t60: 3, bright: r(), pos: 0.08 + 0.4 * r() }), 0.05);
        const noise = scaleTo(pink(y.length, r), 0.001);
        for (const at of [0.1, 0.5, 1, 1.8]) {
          const s = Math.round(at * sr);
          if (rms(y.subarray(s, s + 4096)) < 0.0032) continue; // under 10 dB above the noise
          const p = detectPitch(y.slice(s, s + 4096).map((v, i) => v + noise[i]), sr);
          n++;
          if (!p) { silent++; continue; }
          const c = Math.abs(cents(p.freq, f));
          if (c > 50) wrong++;
          else errors.push(c);
        }
      }
    }
  }
  errors.sort((a, b) => a - b);
  console.log(`  ${n} readings, ${wrong} wrong note, ${silent} none, median ${errors[errors.length >> 1].toFixed(2)}, p95 ${errors[Math.floor(errors.length * 0.95)].toFixed(2)}, max ${errors.at(-1).toFixed(2)} cents`);
  assert.equal(wrong, 0);
  assert.ok(silent / n < 0.02);
  assert.ok(errors[Math.floor(errors.length * 0.95)] < 2);
});

test('no pitch in silence or noise', () => {
  assert.equal(detectPitch(new Float32Array(4096), 48000), null);
  const r = rng(3);
  const white = Float32Array.from({ length: 4096 }, () => r() - 0.5);
  assert.equal(detectPitch(white, 48000), null);
});

test('chroma: silence is zero, a single A is an A, also 30 cents off', () => {
  assert.deepEqual([...chroma(new Float32Array(8192), 48000)], new Array(12).fill(0));
  for (const sr of [44100, 48000]) {
    for (const off of [-30, 0, 30]) {
      const buf = scaleTo(pluck(hz(57, off), sr, 1, rng(5)), 0.05).slice(4000, 4000 + 8192);
      const c = chroma(buf, sr);
      assert.equal(c.length, 12);
      assert.equal(c.indexOf(Math.max(...c)), 9);
      assert.equal(c[9], 1);
    }
  }
});

test('chroma: chord notes are the strongest classes in most strums', () => {
  let ok = 0, n = 0;
  for (const [name, inst] of [['G', 'guitar'], ['C', 'guitar'], ['Em', 'guitar'], ['F', 'guitar'], ['C', 'uke'], ['G', 'uke'], ['Am', 'uke']]) {
    for (let seed = 500; seed < 510; seed++) {
      const { audio, sr } = perform([{ name, dur: 1 }], { seed, inst, detune: 25 });
      const c = [...chroma(audio.slice(sr * 1.3, sr * 1.3 + 8192), sr)];
      const top = c.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((v) => v[1]);
      n++;
      if (top.every((pc) => entry(name, inst).pcs.includes(pc))) ok++;
    }
  }
  console.log(`  top three classes all correct in ${ok} of ${n}`);
  assert.ok(ok / n > 0.75);
  assert.equal(voicing('C', 'uke').length, 4);
});

test('cost per frame', () => {
  const { audio } = perform([{ name: 'G', dur: 2 }], { seed: 1 });
  const buf = audio.slice(60000, 60000 + 8192);
  const time = (f) => {
    for (let i = 0; i < 50; i++) f();
    const t = performance.now();
    for (let i = 0; i < 200; i++) f();
    return (performance.now() - t) / 200;
  };
  const a = time(() => chroma(buf, 48000));
  const b = time(() => detectPitch(buf.subarray(0, 4096), 48000));
  console.log(`  chroma ${a.toFixed(2)} ms, pitch ${b.toFixed(2)} ms`);
  assert.ok(a < 5 && b < 5);
});

// A small stand in for the browser, to check life cycle and error codes.
function browser(t, { fail, mute = false, gum } = {}) {
  const log = [];
  const track = Object.assign(new EventTarget(), { muted: mute, stop: () => log.push('track stop') });
  class Ctx extends EventTarget {
    state = 'suspended';
    sampleRate = 44100;
    constructor() { super(); log.push('context'); }
    async resume() { log.push('resume'); this.state = 'running'; }
    async close() { log.push('close'); this.state = 'closed'; }
    createMediaStreamSource() { return { connect: () => {}, disconnect: () => {} }; }
    createAnalyser() {
      return {
        fftSize: 2048,
        getFloatTimeDomainData(a) { for (let i = 0; i < Math.min(a.length, this.fftSize); i++) a[i] = i; },
      };
    }
  }
  const getUserMedia = gum || (async (c) => {
    log.push(c.audio);
    if (fail) throw Object.assign(new Error('x'), { name: fail });
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  });
  const oldNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  globalThis.AudioContext = Ctx;
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia } }, configurable: true });
  t.after(() => {
    delete globalThis.AudioContext;
    if (oldNav) Object.defineProperty(globalThis, 'navigator', oldNav);
  });
  return { log, track };
}

test('mic: opens inside the tap, reads the newest samples, stops', async (t) => {
  const { log, track } = browser(t);
  const mic = new Mic();
  assert.deepEqual([...mic.read(4)], [0, 0, 0, 0]);
  const job = mic.start();
  assert.deepEqual(log.slice(0, 2), ['context', 'resume']);
  assert.deepEqual(log[2], { echoCancellation: false, noiseSuppression: false, autoGainControl: false });
  await job;
  assert.equal(mic.sampleRate, 44100);
  const b = mic.read(8192);
  assert.equal(b.length, 8192);
  assert.equal(b.at(-1), 16383);
  let why = null;
  mic.onended = (w) => { why = w; };
  track.dispatchEvent(new Event('ended'));
  assert.equal(why, 'ended');
  assert.ok(log.includes('track stop') && log.includes('close'));
  await mic.start(); // can be started again
  mic.stop();
});

test('mic: error codes', async (t) => {
  for (const [fail, code] of [['NotAllowedError', 'denied'], ['NotFoundError', 'missing'], ['NotReadableError', 'failed']]) {
    browser(t, { fail });
    await assert.rejects(new Mic().start(), (e) => e instanceof Error && e.code === code);
  }
  delete globalThis.AudioContext;
  await assert.rejects(new Mic().start(), { code: 'unsupported' });
});

test('mic: stop while the permission question is open releases the mic', async (t) => {
  let answer;
  const stopped = [];
  browser(t, { gum: () => new Promise((ok) => { answer = ok; }) });
  const mic = new Mic();
  const job = mic.start();
  mic.stop();
  answer({ getTracks: () => [{ stop: () => stopped.push(1) }], getAudioTracks: () => [] });
  await assert.rejects(job, { code: 'failed' });
  assert.equal(stopped.length, 1);
});

test('the metronome click does not move Follow me along a song', async () => {
  const { CLICK_HZ } = await import('../js/audio.js');
  const { moves } = await import('./harness.js');
  const sr = 44100;
  const audio = new Float32Array(sr * 12);
  // A click every 0.39 s (154 bpm), beat 1 of each bar higher, 25 ms long.
  for (let k = 0; k * 0.39 < 11.5; k++) {
    const f = k % 4 ? CLICK_HZ.beat : CLICK_HZ.accent;
    const at = Math.round(k * 0.39 * sr);
    for (let i = 0; i < sr * 0.025; i++) audio[at + i] += 0.3 * Math.sign(Math.sin((2 * Math.PI * f * i) / sr)) * Math.exp(-i / (sr * 0.008));
  }
  assert.equal(moves(audio, sr, ['G', 'D', 'Em', 'C']), 0);
});
