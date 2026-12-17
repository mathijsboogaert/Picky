// node test/report.js [firstSeed] [seeds]   Prints the follow numbers.
import { CASES, prepare, summary, moves } from './harness.js';
import { rng, pink, voice, scaleTo, perform } from './synth.js';

const first = Number(process.argv[2] || 1);
const count = Number(process.argv[3] || 10);
const pct = (v) => `${(100 * v).toFixed(0)}%`.padStart(5);
console.log(`seeds ${first} to ${first + count - 1}`);
console.log(`${'case'.padEnd(40)} sync worst ahead  <1s  end  median   p95`);
for (const name of Object.keys(CASES)) {
  const s = summary(Array.from({ length: count }, (_, i) => prepare(name, first + i)));
  console.log(name.padEnd(38) + pct(s.inSync) + pct(s.worst) + pct(s.ahead) + pct(s.hit) + pct(s.endOk), ` ${s.median?.toFixed(2)}s  ${s.p95?.toFixed(2)}s`);
}

console.log('\nshould stay put: total moves, runs with any move');
const sr = 48000;
const still = (label, make, song) => {
  const m = Array.from({ length: count }, (_, i) => moves(make(first + i), sr, song));
  console.log(label.padEnd(38), m.reduce((a, b) => a + b, 0), `${m.filter(Boolean).length}/${count}`);
};
const loop = ['C', 'Am', 'F', 'G', 'C', 'Am'];
still('30 s quiet room', (s) => scaleTo(pink(30 * sr, rng(s)), 0.0005), loop);
still('30 s loud pink noise', (s) => scaleTo(pink(30 * sr, rng(s)), 0.05), loop);
still('30 s talking', (s) => {
  const r = rng(s);
  const v = scaleTo(voice(30, sr, r), 0.05);
  return v.map((x, i) => x + 0.003 * (r() - 0.5));
}, loop);
const held = (name, next, opt) => still(`15 s of ${name}, next is ${next}${opt ? ', one strum' : ''}`, (s) => perform([{ name, dur: 15 }], { seed: s, ...opt }).audio, [name, next, name, next]);
for (const [a, b] of [['C', 'Am'], ['Am', 'C'], ['G', 'Em'], ['Em', 'G'], ['Cmaj7', 'Em'], ['Em', 'Cmaj7'], ['D', 'Dsus4'], ['G', 'G7'], ['C', 'Cmaj7']]) held(a, b);
held('C', 'Am', { strumsPer: 1 });
held('Cmaj7', 'Em', { strumsPer: 1 });
for (const w of ['Bm', 'Am', 'Em']) still(`15 s of wrong ${w}, expecting D`, (s) => perform([{ name: 'G', dur: 2 }, { name: w, dur: 15 }], { seed: s }).audio, ['G', 'D', 'Dm', 'C']);
