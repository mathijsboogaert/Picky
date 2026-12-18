import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { makeLink, readLink, findLink, withoutCover } from '../js/share.js';

const dir = new URL('../songs/', import.meta.url);
const songs = readdirSync(dir).filter((f) => f.endsWith('.cho')).map((f) => ({ id: f.replace(/\.cho$/, ''), source: readFileSync(new URL(f, dir), 'utf8') }));
songs.push({ id: 'my-cafe-song-lq2x', source: '{title: Café à Noël 🎸}\n{artist: Zoë & Søren}\n\n{section: Verse}\n[G]Señor, [C]naïve 😀 [D]über\n' });

test('a link carries every song back unchanged', async () => {
  for (const s of songs) assert.deepEqual(await readLink(await makeLink(s.id, s.source)), s, s.id);
});

test('links are found in a message and stay short', async () => {
  const link = await makeLink('crazy-little-thing-called-love', withoutCover(songs.find((s) => s.id === 'crazy-little-thing-called-love').source), 'https://example.org/picky/');
  assert.match(link, /^https:\/\/example\.org\/picky\/#get\/1\.[A-Za-z0-9_-]+$/);
  assert.ok(link.length < 6000);
  assert.equal(findLink(`Listen to this\n${link}\nbye`), link.split('#get/')[1]);
  assert.equal(findLink('no link here'), null);
});

test('shipped songs leave out cover and Apple lines', () => {
  const s = withoutCover('{title: A}\n{apple: https://x}\n{cover: https://y}\n{key: G}\n');
  assert.equal(s, '{title: A}\n{key: G}\n');
});

test('broken and newer links say why', async () => {
  const link = await makeLink('my-x', '{title: X}\n[G:4]\n');
  const data = link.split('#get/')[1];
  assert.deepEqual(await readLink(data.slice(0, Math.floor(data.length / 2))), { error: 'broken' });
  assert.deepEqual(await readLink('#get/9.xyz'), { error: 'newer' });
  assert.deepEqual(await readLink('#get/nonsense'), { error: 'broken' });
  assert.deepEqual(await readLink('1.!!!'), { error: 'broken' });
  assert.deepEqual(await readLink(link), { id: 'my-x', source: '{title: X}\n[G:4]\n' });
});
