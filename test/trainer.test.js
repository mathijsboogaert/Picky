import test from 'node:test';
import assert from 'node:assert/strict';
import { perform } from './synth.js';
import { frames } from './harness.js';
import { ChangeCounter, Trainer } from '../js/trainer.js';
import { hardestPair } from '../js/music.js';

test('the change counter counts switches between two chords', () => {
  for (const [a, b] of [['G', 'C'], ['D', 'Dsus4'], ['C', 'Am']]) {
    const play = Array.from({ length: 16 }, (_, i) => ({ name: i % 2 ? b : a, dur: 1.4 }));
    const counter = new ChangeCounter(a, b);
    for (const fr of frames(perform(play, { sr: 44100, seed: 7 }))) counter.push(fr);
    assert.ok(Math.abs(counter.count - 15) <= 2, `${a} and ${b}: ${counter.count} of 15`);
  }
});

test('the change counter does not count one chord held', () => {
  const counter = new ChangeCounter('G', 'C');
  for (const fr of frames(perform([{ name: 'G', dur: 12 }], { sr: 44100, seed: 3 }))) counter.push(fr);
  assert.ok(counter.count <= 1, `${counter.count}`);
});

test('hardest pair: the hardest change heard more than once, ties by how often', () => {
  const ev = (names) => names.map((name) => ({ name }));
  assert.deepEqual({ ...hardestPair(ev(['G', 'C', 'G', 'C', 'F', 'G', 'C'])), cost: 0 }, { a: 'G', b: 'C', key: 'G>C', count: 4, cost: 0 });
  assert.equal(hardestPair(ev(['C', 'F', 'C', 'F', 'G', 'C'])).key, 'C>F');
  assert.equal(hardestPair(ev(['G', 'G'])), null);
  // Both directions are one pair; a rest is not a chord.
  assert.deepEqual({ ...hardestPair([...ev(['D', 'Bm']), { name: 'Rest', rest: true }, ...ev(['Bm', 'D', 'G'])]), cost: 0 }, { a: 'D', b: 'Bm', key: 'D>Bm', count: 2, cost: 0 });
});

test('the trainer: microphone blocked, it still runs the minute for him to count', async () => {
  const mic = { start: () => Promise.reject(Object.assign(new Error('no'), { code: 'denied' })), stop() {}, read: () => new Float32Array(8192), sampleRate: 48000 };
  globalThis.requestAnimationFrame ??= (f) => setTimeout(() => f(performance.now()), 16);
  globalThis.cancelAnimationFrame ??= (id) => clearTimeout(id);
  const states = [];
  const t = new Trainer({ a: 'G', b: 'C', countIn: false, mic, onState: () => states.push(t.phase) });
  await t.start();
  assert.equal(t.blocked, 'denied');
  assert.equal(t.phase, 'run');
  t.stop();
  assert.equal(t.phase, 'idle');
  assert.ok(states.includes('asking'));
});
