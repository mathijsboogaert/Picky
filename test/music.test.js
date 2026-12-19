import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/music.js';
import { importSheet, parseSong, chordNames, toChordPro } from '../js/chordpro.js';

const ROOTS = ['C','C#','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const Q = ['', 'm', '7', 'm7', 'maj7', 'sus2', 'sus4', 'add9', '6', 'm6', '9', 'dim', 'dim7', 'm7b5', 'aug', '7sus4', '5'];

test('every shape only sounds notes of its chord and contains the root and third', () => {
  const bad = [];
  for (const inst of ['guitar', 'ukulele']) for (const r of ROOTS) for (const q of Q) {
    const name = r + q; const c = M.parseChord(name); const s = M.chordShape(name, inst);
    if (!s) { if (!(inst === 'ukulele' && q === '5')) bad.push(`${inst} ${name} none`); continue; }
    const open = M.INSTRUMENTS[inst].strings;
    const pcs = M.chordPcs(c);
    const on = s.frets.map((f, i) => (f === null ? null : (open[i] + f) % 12)).filter((x) => x !== null);
    const need = pcs.filter((p) => p !== (c.root + 7) % 12);
    const miss = inst === 'ukulele' && name === 'D7' ? [] : need.filter((p) => !on.includes(p)); // the usual D7 leaves out D
    if (on.some((p) => !pcs.includes(p)) || miss.length) bad.push(`${inst} ${name} ${s.frets.map((f) => f ?? 'x').join('')} miss ${miss}`);
    const held = s.frets.filter((f) => f); if (held.length && Math.max(...held) - Math.min(...held) > 3) bad.push(`${inst} ${name} stretch ${s.frets}`);
    s.frets.forEach((f, i) => { if (f && !s.fingers[i]) bad.push(`${inst} ${name} finger ${s.frets} ${s.fingers}`); if (!f && s.fingers[i]) bad.push(`${inst} ${name} ghost finger ${s.frets} ${s.fingers}`); });
  }
  assert.deepEqual(bad, []);
});
test('slash chords have the right bass', () => {
  for (const n of ['G/B','D/F#','C/G','Am/G','C/B','A/C#','C/E','G/F#','Bb/D','F/A','E/G#','Em/D']) {
    const s = M.chordShape(n); const c = M.parseChord(n); const i = s.frets.findIndex((f) => f !== null);
    assert.equal((M.INSTRUMENTS.guitar.strings[i] + s.frets[i]) % 12, c.bass, `${n} ${s.frets}`);
  }
});
test('names and transposing', () => {
  for (const n of ['F#m7','Bbmaj7','CM7','C°','Asus','Dm(maj7)','G6/9','E7#9','Bb/D','Cmin7']) assert.ok(M.parseChord(n), n);
  for (const n of ['Hello','Am I','Add','Bad','H7','Everybody','And','']) assert.equal(M.parseChord(n), null, n);
  assert.equal(M.parseChord('CM7').quality, 'maj7');
  assert.equal(M.transposeChord('Bb/D', 2), 'C/E');
  assert.equal(M.guessKey(['G','C','D','G']), 'G');
  assert.equal(M.guessKey(['Am','F','C','G','Am']), 'Am');
  assert.equal(M.guessKey(['F','Bb','C','F']), 'F');
  assert.equal(M.easiestCapo(['F','Bb','C','Dm']) > 0, true);
});
test('pasted sheet', () => {
  const r = importSheet('Capo: 2nd fret\nKey: A\n\n[Verse 1]\nG        C       G\nAmazing  place   to be\n\nChorus:\nAm  F  C/E\n\ne|--0--3---|\nB|--1--1---|\nA day in the sun');
  assert.equal(r.meta.capo, '2'); assert.equal(r.meta.key, 'A');
  assert.match(r.body, /\[G\]Amazing  \[C\]place   \[G\]to be/);
  assert.match(r.body, /\{section: Chorus\}\n\[Am\] \[F\] \[C\/E\]/);
  assert.match(r.body, /start_of_tab/);
  const song = parseSong(toChordPro({ title: 'T', capo: 2, body: r.body }));
  assert.deepEqual(chordNames(song), ['G','C','G','Am','F','C/E']);
  assert.equal(song.lines.at(-1).parts[0].text, 'A day in the sun');
});
test('difficulty follows the rubric', () => {
  assert.equal(M.difficulty(['G','C','D','G'], { changesPerBar: 1, tempo: 90 }).level, 1);
  assert.ok(M.difficulty(['G','Bm','D','G'], { changesPerBar: 1, tempo: 90 }).level >= 3);
  // Tempo and technique count too.
  assert.ok(M.difficulty(['G','C','D'], { changesPerBar: 2, tempo: 160 }).level > M.difficulty(['G','C','D'], { changesPerBar: 2, tempo: 80 }).level);
  assert.ok(M.difficulty(['G','C','D'], { picking: true, riffs: true }).level >= 2);
  assert.equal(M.difficulty(['C','F','Am'], { instrument: 'ukulele', changesPerBar: 1, tempo: 90 }).level, 1);
});
test('timing, strums and quick variations', async () => {
  const { timeline, strumsFor, parseStrum, copyTiming, parseSong: ps } = await import('../js/chordpro.js');
  const song = ps('{strum: D - D U D - D U}\n[D:2] [Dsus4:1] [D:1] [G:4]');
  const t = timeline(song);
  assert.deepEqual(t.map((e) => [e.name, e.beats, e.at, e.group]), [['D', 2, 0, 0], ['Dsus4', 1, 2, 0], ['D', 1, 3, 0], ['G', 4, 4, 1]]);
  const p = parseStrum('D - D U D - D U');
  assert.equal(strumsFor(t[0], p).slots.join(''), 'D-DU');
  assert.equal(strumsFor(t[1], p).slots.join(''), 'D-');
  assert.deepEqual(strumsFor({ beats: 8, at: 0 }, p).times, 2);
  assert.equal(copyTiming('[D]a [Dsus4]b [D]c [Em]x [G]d', song), '[D:2]a [Dsus4:1]b [D:1]c [Em]x [G:4]d');
  assert.equal(importSheet('D Dsus4 D   x4').body.split('\n').length, 4);
});
test('every song file adds up to whole bars per line', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const { timeline, beatsInBar } = await import('../js/chordpro.js');
  for (const f of readdirSync('songs').filter((x) => x.endsWith('.cho'))) {
    const s = parseSong(readFileSync(`songs/${f}`, 'utf8')); const sums = {};
    if (s.meta.meter) continue; // changes time along the way
    for (const e of timeline(s)) sums[e.line] = (sums[e.line] ?? 0) + e.beats;
    for (const [l, n] of Object.entries(sums)) assert.equal(n % beatsInBar(s.meta.time), 0, `${f} line ${l}: ${n}`);
  }
});
test('words without chords get the chart chords', async () => {
  const { fitWords, parseSong: ps, timeline } = await import('../js/chordpro.js');
  const chart = ps('{section: Intro}\n[D:2] [Dsus4:1] [D:1]\n{section: Verse 1}\n[G:4] [D:4] [F:4] [C:4]\n{section: Verse 2}\n{rest: 16}\n{section: Verse 3}\n[G:8] [C:8]');
  const out = fitWords('[Verse 1]\nred boat on the water\nblue sky over me\n\nsoft voices only\n\nwalking home again\nnow we go', chart);
  assert.match(out, /\{section: Intro\}\n\[D:2\] \[Dsus4:1\] \[D:1\]/);
  assert.match(out, /\[G:4\]red boat .*\[D:4\].*water\n\[F:4\]blue sky \[C:4\]over me/);
  assert.match(out, /\{rest: 16\}/);
  assert.match(out, /\[G:8\]walking home again\n\[C:8\]now we go/);
  assert.deepEqual(timeline(ps(out)).map((e) => e.beats), timeline(chart).map((e) => e.beats));
});
test('a pasted sheet places the chart chords and keeps their timing', async () => {
  const { keepChartChords, parseSong: ps, timeline, importSheet: imp } = await import('../js/chordpro.js');
  const chart = ps('[D:2] [Dsus4:1] [D:1]\n[G:4] [C:2] [G/B:2]\n[D:4] [Bb:2] [C:2] [D:8]');
  const sheet = imp('D          G        C\nred boat on the blue water now\nD            Bb   C        D\nwe go home again, la la la la').body;
  const r = keepChartChords(sheet, chart);
  assert.equal(r.matched, 7);
  const part = keepChartChords(imp('G        C\nred boat on the water').body, ps('{section: Intro}\n[D:4]\n{section: Verse}\n[G:4] [C:4]\n[Bb:4] [F:4]'));
  assert.equal(part.body, '{section: Intro}\n[D:4]\n\n[G:4]red boat [C:4]on the water\n\n[Bb:4] [F:4]');
  assert.match(r.body, /\[D:2\]\[Dsus4:1\]\[D:1\]red boat/);
  assert.match(r.body, /on\[G:4\] the blue\[C:2\]\[G\/B:2\] water/);
  assert.deepEqual(timeline(ps(r.body)).map((e) => [e.name, e.beats]), timeline(chart).map((e) => [e.name, e.beats]));
  assert.equal(keepChartChords('[Am]la [E]la [F]la', chart), null);
  const intro = ps('{section: Intro}\n[D:4]\n[D:4]\n{section: Verse 1}\n[D:4] [G:4]\n{section: Verse 2}\n[D:4] [G:4]');
  assert.match(keepChartChords(imp('D        G\nred boat on the water').body, intro).body, /^\{section: Intro\}\n\[D:4\]\n\[D:4\]\n\n\[D:4\]red/);
  assert.match(keepChartChords(imp('[Verse 2]\nD        G\nred boat on the water').body, intro).body, /\{section: Verse 1\}\n\[D:4\] \[G:4\]\n\n\{section: Verse 2\}\n\[D:4\]red/);
});

test('style lines under a section mix picking and strumming', async () => {
  const { parseSong, mixes, carryStyles, stripHead } = await import('../js/chordpro.js');
  const src = '{title: T}\n{view: strum}\n{pick: B 3 2 1}\n\n{section: Intro}\n{view: pick}\n[G:4]\n\n{section: Verse 1}\n{view: strum}\n[C:4]';
  const song = parseSong(src);
  assert.equal(song.meta.view, 'strum');
  assert.equal(song.meta.pick, 'B 3 2 1');
  assert.deepEqual(song.lines.filter((l) => l.type === 'style').map((l) => l.value), ['pick', 'strum']);
  assert.ok(mixes(song));
  assert.match(stripHead(src), /\{view: pick\}/);
  assert.doesNotMatch(stripHead(src), /\{title/);
  const pasted = carryStyles('{section: Intro}\n[G]Hey\n\n{section: Verse}\n[C]words', song);
  assert.match(pasted, /Intro\}\n\{view: pick\}/);
  assert.match(pasted, /Verse\}\n\{view: strum\}/);
});

test('teacher shape fixes: small F, playable Fadd9, ukulele Eb and Fmaj7', () => {
  const ids = (name, inst) => M.chordShapes(name, inst).map(M.shapeId);
  assert.deepEqual(ids('F').slice(0, 2), ['1,3,3,2,1,1', 'x,x,3,2,1,1']);
  assert.equal(M.shapeId(M.chordShape('Fadd9')), 'x,x,3,2,1,3');
  assert.equal(M.shapeLevel('Eb', 'ukulele'), 1);
  assert.equal(M.shapeLevel('Bb', 'ukulele'), 2);
  assert.equal(M.shapeId(M.chordShape('Fmaj7', 'ukulele')), '5,5,0,0');
  assert.ok(ids('Fmaj7', 'ukulele').includes('2,4,1,3'));
});

test('power chords count as one chord', () => {
  const riff = M.difficulty(['E5', 'A5', 'B5', 'D5', 'G5', 'C5'], { riffs: true });
  assert.equal(riff.points.chords, 0);
  assert.equal(M.difficulty(['G', 'C', 'D', 'E5', 'A5', 'B5'], { riffs: true }).points.chords, 1);
});
