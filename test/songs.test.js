import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {} };
const { store } = await import('../js/store.js');
const { view } = await import('../js/songs.js');
const M = await import('../js/music.js');

const BOTH = { id: 'both-song', source: '{title: Both}\n{instrument: both}\n{capo: 2}\n{tempo: 90}\n{time: 4/4}\n\n{section: Verse}\n[G:4] [C:4] [D:4] [G:4]\n' };
const UKE = { id: 'uke-song', source: '{title: Uke}\n{instrument: ukulele}\n{level: 4}\n{tempo: 90}\n\n{section: Verse}\n[C:4] [F:4] [G7:4] [C:4]\n' };

test('a song for both follows the chosen instrument, a single one opens on its own', () => {
  store.inst = 'guitar';
  assert.equal(view(BOTH).inst, 'guitar');
  store.inst = 'ukulele';
  assert.equal(view(BOTH).inst, 'ukulele');
  const GUITAR = { id: 'gtr-song', source: '{title: Gtr}\n{instrument: guitar}\n\n{section: Verse}\n[G:4]\n' };
  assert.equal(view(GUITAR).inst, 'guitar');
  store.inst = 'guitar';
  assert.equal(view(UKE).inst, 'ukulele');
});

test('capo and key are kept per instrument', () => {
  store.prefs[BOTH.id] = { capo: { ukulele: 0 }, steps: { guitar: 2 } };
  store.inst = 'guitar';
  let v = view(BOTH);
  assert.equal(v.capo, 2);
  assert.equal(v.baseCapo, 2);
  assert.equal(v.steps, 2);
  assert.deepEqual(v.unique, ['A', 'D', 'E']);
  store.inst = 'ukulele';
  v = view(BOTH);
  assert.equal(v.capo, 0);
  assert.equal(v.steps, 0);
  assert.deepEqual(v.unique, ['G', 'C', 'D']);
  delete store.prefs[BOTH.id];
});

test('a level set in the file holds until the key changes', () => {
  assert.equal(view(UKE).level.level, 4);
  store.prefs[UKE.id] = { steps: { ukulele: 1 } };
  assert.notEqual(view(UKE).level.level, 4);
  delete store.prefs[UKE.id];
});

test('view is worked out again only when something changed', () => {
  store.inst = 'guitar';
  const a = view(BOTH);
  assert.equal(view(BOTH).level, a.level, 'same answer from the cache');
  store.prefs[BOTH.id] = { fav: true };
  const b = view(BOTH);
  assert.equal(b.fav, true);
  assert.notEqual(b.level, a.level);
  // A new chosen shape can change how hard a song is.
  M.setChosenShapes({ guitar: { G: '3,5,5,4,3,3' } });
  assert.notEqual(view(BOTH).level, b.level);
  M.setChosenShapes({});
  // A changed source is a different song.
  const c = view({ ...BOTH, source: BOTH.source.replace('[D:4]', '[Bm:4]') });
  assert.deepEqual(c.unique, ['G', 'C', 'Bm']);
  delete store.prefs[BOTH.id];
});
