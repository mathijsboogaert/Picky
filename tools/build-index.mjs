// Collects songs/*.cho into songs/index.json. Run after adding or changing a song:
//   node tools/build-index.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseSong, chordNames } from '../js/chordpro.js';

const dir = new URL('../songs/', import.meta.url);
const INSTRUMENTS = ['guitar', 'ukulele', 'both'];
const problems = [];
const songs = readdirSync(dir).filter((f) => f.endsWith('.cho')).sort().map((file) => {
  const source = readFileSync(new URL(file, dir), 'utf8');
  const song = parseSong(source);
  if (!song.meta.title) problems.push(`${file}: no {title: ...}`);
  if (!INSTRUMENTS.includes(song.meta.instrument)) problems.push(`${file}: {instrument: ...} must be guitar, ukulele or both`);
  if (!chordNames(song).length) problems.push(`${file}: no chords found`);
  const written = song.lines.flatMap((l) => (l.parts ?? []).filter((p) => p.chord).map((p) => p.chord));
  const unknown = [...new Set(written)].filter((c) => !chordNames(song).includes(c));
  if (unknown.length) problems.push(`${file}: unknown chords ${unknown.join(', ')}`);
  return { id: file.replace(/\.cho$/, ''), source };
});
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
writeFileSync(new URL('index.json', dir), `${JSON.stringify({ songs }, null, 1)}\n`);
console.log(`${songs.length} songs in songs/index.json`);
