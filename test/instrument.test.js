import test from 'node:test';
import assert from 'node:assert/strict';
import { InstrumentEar } from '../js/instrument-ear.js';
import { pluck, hz, pink, rng } from './synth.js';

const SR = 48000;
// A phone microphone hears little of the lowest notes.
function phone(buf, cut) {
  const a = Math.exp((-2 * Math.PI * cut) / SR);
  for (let pass = 0; pass < 2; pass++) {
    let x1 = 0; let y = 0;
    for (let i = 0; i < buf.length; i++) { y = a * (y + buf[i] - x1); x1 = buf[i]; buf[i] = y; }
  }
  return buf;
}
function strum(notes, seed, { cut = 130, out = 100, noise = 0.01, hum = 0 } = {}) {
  const rand = rng(seed);
  const buf = new Float32Array(SR * 2);
  const all = (rand() * 2 - 1) * out;
  notes.forEach((m, k) => {
    const y = pluck(hz(m, all + (rand() * 2 - 1) * out * 0.5), SR, 1.2, rand, { t60: m < 60 ? 4 : 1.6, bright: 0.2 + 0.6 * rand(), pos: 0.1 + 0.15 * rand() });
    const at = Math.round(SR * (0.5 + k * 0.012));
    const amp = 0.06 * (0.6 + 0.8 * rand());
    y.forEach((v, i) => { buf[at + i] += v * amp; });
  });
  const hiss = pink(buf.length, rand);
  phone(buf, cut);
  for (let i = 0; i < buf.length; i++) buf[i] += hiss[i] * noise * 0.1 + hum * Math.sin((2 * Math.PI * 100 * i) / SR);
  return buf;
}
function hear(buf) {
  const ear = new InstrumentEar();
  for (let t = 8192; t < buf.length; t += 3200) {
    const r = ear.push(buf.subarray(t - 8192, t), SR, 3200 / SR);
    if (r) return r;
  }
  return null;
}
const KINDS = { guitar: [40, 45, 50, 55, 59, 64], ukulele: [67, 60, 64, 69], 'ukulele low G': [55, 60, 64, 69] };
for (const [kind, notes] of Object.entries(KINDS)) {
  test(`one strum: ${kind}, out of tune, through a phone microphone`, () => {
    let right = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const r = hear(strum(notes, seed * 31, { cut: seed % 2 ? 80 : 160 }));
      if (r?.instrument === kind.split(' ')[0] && !!r.lowG === kind.endsWith('low G')) right++;
    }
    assert.ok(right >= 53, `${right} of 60`);
  });
}
test('mains hum does not turn a ukulele into a guitar', () => {
  let right = 0;
  for (let seed = 1; seed <= 30; seed++) if (hear(strum(KINDS.ukulele, seed * 7, { hum: 0.002 }))?.instrument === 'ukulele') right++;
  assert.ok(right >= 27, `${right} of 30`);
});
// Not perfect: he can always switch by hand.
test('one high string is usually recognised as not enough', () => {
  let asks = 0;
  for (let seed = 1; seed <= 30; seed++) if (hear(strum([64], seed))?.single) asks++;
  assert.ok(asks >= 18, `${asks} of 30`);
});
test('silence and a quiet room say nothing', () => {
  assert.equal(hear(strum([], 3)), null);
});
