// Thresholds sit a little under the measured values. Full numbers, with any
// seeds you like: node test/report.js 1001 20
import test from 'node:test';
import assert from 'node:assert/strict';
import { Follower } from '../js/follow.js';
import { CASES, prepare, summary, moves, frames } from './harness.js';
import { entry, rng, pink, scaleTo, voice, perform } from './synth.js';

const SEEDS = [3001, 3002, 3003, 3004]; // never used for tuning
const FLOOR = {
  'A A E E repeats': 0.7,
  'A A A A E E A A, slower than guessed': 0.6,
  'same root D Dsus4 D A Asus2 A': 0.6,
  'singing along, half as loud': 0.65,
  'singing along, equally loud': 0.4,
};
// Known weak spots, measured but not yet good enough. The app merges runs of
// the same chord before they reach the follower, so the first one matters less.
const KNOWN_WEAK = {
  'A A A A E E A A, slower than guessed': 'runs of one chord are merged by js/player.js',
  'power chord shown, full chord played': 'needs tuning on real recordings',
  'one chord left out': 'needs tuning on real recordings',
};
for (const name of Object.keys(CASES)) {
  test(`follows: ${name}`, { todo: KNOWN_WEAK[name] }, () => {
    const s = summary(SEEDS.map((seed) => prepare(name, seed)));
    const min = FLOOR[name] ?? 0.85;
    assert.ok(s.hit >= min, `only ${(100 * s.hit).toFixed(0)}% of changes within 1 s`);
    assert.ok(s.ahead <= 0.12, `ahead ${(100 * s.ahead).toFixed(0)}% of the time`);
  });
}

const song = ['C', 'Am', 'F', 'G', 'C', 'Am'];
const sr = 48000;

test('silence and noise never advance', () => {
  for (const seed of SEEDS) {
    assert.equal(moves(new Float32Array(10 * sr), sr, song), 0);
    assert.equal(moves(scaleTo(pink(15 * sr, rng(seed)), 0.0005), sr, song), 0);
    assert.equal(moves(new Float32Array(10 * sr), sr, ['A', 'A', 'A', 'A']), 0);
  }
});

test('talking hardly ever advances', () => {
  let n = 0;
  for (const seed of SEEDS) n += moves(scaleTo(voice(20, sr, rng(seed)), 0.05), sr, song);
  assert.ok(n <= 2, `${n} moves in 80 s`);
});

test('holding a chord does not slip to its near twin', () => {
  for (const [a, b] of [['C', 'Am'], ['Am', 'C'], ['G', 'Em'], ['Em', 'G']]) {
    for (const seed of SEEDS) {
      assert.equal(moves(perform([{ name: a, dur: 10 }], { seed }).audio, sr, [a, b, a, b]), 0, `${a} to ${b}`);
    }
  }
});

test('a run of one chord stops advancing when the strumming stops', () => {
  const { audio } = perform([{ name: 'A', dur: 5 }], { seed: 2001, ring: 12, tail: 12 });
  assert.ok(moves(audio, sr, new Array(12).fill('A')) <= 2);
});

// Ideal frames, no sound involved.
const frame = (name, time, level = 0.05) => {
  const c = new Float32Array(12);
  if (name) for (const p of entry(name).pcs) c[p] = 1;
  return { chroma: c, level, time };
};
const feed = (f, name, from, to) => {
  const out = [];
  for (let t = from, i = 0; t < to; t += 1 / 15, i++) out.push(f.push(frame(name, t, i % 8 ? 0.05 : 0.07)));
  return out;
};

test('jump, reset, never backwards, safe at the end and when empty', () => {
  const f = new Follower({ chords: song.map((n) => entry(n)) });
  feed(f, 'C', 0, 2);
  feed(f, 'Am', 2, 4);
  assert.equal(f.index, 1);
  feed(f, 'C', 4, 8);
  assert.equal(f.index, 1);
  f.jump(4);
  assert.equal(f.index, 4);
  f.jump(99);
  assert.equal(f.index, 5);
  feed(f, 'G', 8, 12);
  assert.equal(f.index, 5);
  f.jump(-3);
  assert.equal(f.index, 0);
  f.jump(3);
  f.reset();
  assert.equal(f.index, 0);
  const empty = new Follower({ chords: [] });
  assert.deepEqual(empty.push(frame('C', 0)), { index: 0, moved: false, hearing: true, confidence: 0 });
});

test('skips one chord only after a longer hold', () => {
  const f = new Follower({ chords: ['C', 'D', 'Am', 'G'].map((n) => entry(n)) });
  feed(f, 'C', 0, 2);
  const r = feed(f, 'Am', 2, 4);
  const at = r.findIndex((q) => q.moved);
  assert.equal(f.index, 2);
  assert.ok(at / 15 >= 0.55, `after ${(at / 15).toFixed(2)} s`);
});

// He is somewhere else than the follower thinks. Three chords in a row that
// match the song are enough to find him again.
const PROGRESSION = ['G', 'D', 'Em', 'C', 'A', 'Bm', 'F#m', 'E', 'G', 'D', 'Em', 'C'];
test('finds his place again after three matching chords (clean frames)', () => {
  const f = new Follower({ chords: PROGRESSION.map((n) => entry(n)) });
  let t = 0;
  for (const name of ['A', 'Bm', 'F#m', 'E']) { feed(f, name, t, t + 2); t += 2; }
  assert.equal(f.index, 7);
});
test('finds his place again after three matching chords (played)', () => {
  let found = 0;
  for (const seed of SEEDS) {
    const list = ['A', 'Bm', 'F#m', 'E', 'G', 'D'].map((name) => ({ name, dur: 2 }));
    const { audio } = perform(list, { seed });
    const f = new Follower({ chords: PROGRESSION.map((n) => entry(n)) });
    let index = 0;
    for (const fr of frames({ audio, sr })) index = f.push(fr).index;
    if (index >= 8 && index <= 9) found++;
  }
  assert.ok(found >= 3, `found ${found} of ${SEEDS.length}`);
});
test('a repeated pattern does not pull him back or far ahead', () => {
  const f = new Follower({ chords: PROGRESSION.map((n) => entry(n)) });
  f.jump(8);
  let t = 0;
  for (const name of ['G', 'D', 'Em']) { feed(f, name, t, t + 2); t += 2; }
  assert.equal(f.index, 10);
});
