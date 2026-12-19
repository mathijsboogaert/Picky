import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const files = (dir) => readdirSync(new URL(dir, root)).flatMap((name) => {
  const path = `${dir}/${name}`;
  return statSync(new URL(path, root)).isDirectory() ? files(path) : [path];
});

test('every file the app uses is in the offline copy', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const listed = new Set([...sw.matchAll(/'([^']+\.[a-z0-9]+)'/g)].map((m) => m[1]));
  // Hidden files and licence texts are not used by the app.
  const used = (f) => !f.split('/').pop().startsWith('.') && !f.endsWith('.txt');
  const missing = ['js', 'css', 'icons', 'fonts', 'art'].flatMap(files).filter((f) => used(f) && !listed.has(f));
  assert.deepEqual(missing, []);
  // And nothing listed that is gone.
  const gone = [...listed].filter((f) => !f.startsWith('http') && /^(js|css|icons|fonts|art|songs)\//.test(f)).filter((f) => { try { statSync(new URL(f, root)); return false; } catch { return true; } });
  assert.deepEqual(gone, []);
});
