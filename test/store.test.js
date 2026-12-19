import test from 'node:test';
import assert from 'node:assert/strict';

// A stand in for the phone's storage. full: every save fails.
const disk = { data: {}, full: false };
globalThis.localStorage = {
  getItem: (k) => disk.data[k] ?? null,
  setItem: (k, v) => { if (disk.full) throw new Error('QuotaExceededError'); disk.data[k] = String(v); },
};
let fresh = 0;
// A new copy of store.js, reading what is saved now.
async function open(saved) {
  disk.data = saved === undefined ? {} : { picky: typeof saved === 'string' ? saved : JSON.stringify(saved) };
  disk.full = false;
  return import(`../js/store.js?copy=${++fresh}`);
}

test('a fresh phone starts with the defaults', async () => {
  const { store } = await open();
  assert.deepEqual(store.mine, []);
  assert.deepEqual(store.lib, { sort: 'recent' });
  assert.equal(store.size, 19);
  assert.deepEqual(store.known, { guitar: [], ukulele: [] });
});

test('unreadable or odd saved data starts fresh', async () => {
  for (const bad of ['{not json', '[1,2]', 'null', '"text"']) {
    const { store } = await open(bad);
    assert.deepEqual(store.mine, [], bad);
    assert.deepEqual(store.prefs, {}, bad);
  }
  const { store } = await open({ mine: [{ id: 'Bad Id', source: 'x' }, { id: 'ok-1', source: 'y' }, { id: 'no-source' }], size: 99, known: { guitar: ['G', 3] } });
  assert.deepEqual(store.mine, [{ id: 'ok-1', source: 'y' }]);
  assert.equal(store.size, 19);
  assert.deepEqual(store.known.guitar, ['G']);
});

test('the old library and tuner instruments become one instrument', async () => {
  const inst = async (saved) => { const { store } = await open(saved); return [store.inst, store.lib, store.tuner]; };
  assert.deepEqual(await inst({ lib: { inst: 'ukulele', sort: 'title' } }), ['ukulele', { sort: 'title', plays: ['ukulele'] }, { low: false }]);
  assert.deepEqual(await inst({ lib: { plays: ['ukulele', 'banjo'] } }), ['ukulele', { sort: 'recent', plays: ['ukulele'] }, { low: false }]);
  // Both ticked says nothing: the tuner decides, else guitar.
  assert.deepEqual(await inst({ lib: { plays: ['guitar', 'ukulele'] }, tuner: { inst: 'ukulele', low: true } }), ['ukulele', { sort: 'recent', plays: ['guitar', 'ukulele'] }, { low: true }]);
  assert.deepEqual(await inst({ lib: { inst: 'all' }, tuner: { inst: 'banjo' } }), ['guitar', { sort: 'recent' }, { low: false }]);
  assert.deepEqual(await inst({}), ['guitar', { sort: 'recent' }, { low: false }]);
  // Saved by this Picky: kept as it is.
  assert.deepEqual(await inst({ inst: 'ukulele', lib: { plays: ['guitar'] }, tuner: { inst: 'guitar' } }), ['ukulele', { sort: 'recent', plays: ['guitar'] }, { low: false }]);
});

test('choosing the instrument saves it', async () => {
  const { store, setInstrument } = await open();
  setInstrument('ukulele');
  assert.equal(store.inst, 'ukulele');
  assert.equal(JSON.parse(disk.data.picky).inst, 'ukulele');
  setInstrument('banjo');
  assert.equal(store.inst, 'ukulele');
});

test('old song settings move to capo and key per instrument', async () => {
  const { store } = await open({ prefs: { a: { inst: 'ukulele', capo: 3, steps: -2, fav: true }, b: { capo: { guitar: 1, ukulele: 'x' } }, c: 'junk' } });
  assert.deepEqual(store.prefs.a, { capo: { guitar: 3, ukulele: 3 }, steps: { guitar: -2, ukulele: -2 }, fav: true });
  assert.deepEqual(store.prefs.b, { capo: { guitar: 1 } });
  assert.equal('c' in store.prefs, false);
});

test('a favourite that cannot be saved stays as it was', async () => {
  const { store, toggleFavourite } = await open();
  assert.equal(toggleFavourite('song-a'), true);
  disk.full = true;
  assert.equal(toggleFavourite('song-a'), true);
  assert.equal(store.prefs['song-a'].fav, true);
});

test('deleting a song takes its settings along, or nothing when full', async () => {
  const { store, deleteSong, save } = await open({ mine: [{ id: 'my-x', source: 's' }], prefs: { 'my-x': { fav: true } } });
  disk.full = true;
  assert.equal(deleteSong('my-x'), false);
  assert.equal(store.mine.length, 1);
  assert.equal(store.prefs['my-x'].fav, true);
  disk.full = false;
  assert.equal(deleteSong('my-x'), true);
  assert.deepEqual(store.mine, []);
  assert.equal('my-x' in store.prefs, false);
  assert.equal(save(), true);
});

test('a backup adds songs, chords, shapes and favourites', async () => {
  const { store, restore, backup } = await open({ mine: [{ id: 'my-a', source: 'old' }], known: { guitar: ['G'] }, shapes: { guitar: { F: '1,3,3,2,1,1' } } });
  const text = JSON.stringify({ app: 'picky', mine: [{ id: 'my-a', source: 'new' }, { id: 'my-b', source: 'b' }], known: { guitar: ['C'], ukulele: ['F'] }, shapes: { guitar: { F: 'x,x,3,2,1,1', C: 'x,3,2,0,1,0' } }, prefs: { 'my-b': { fav: true, capo: 4 } } });
  assert.equal(restore(text), 2);
  assert.deepEqual(store.mine, [{ id: 'my-a', source: 'new' }, { id: 'my-b', source: 'b' }]);
  assert.deepEqual(store.known, { guitar: ['G', 'C'], ukulele: ['F'] });
  assert.deepEqual(store.shapes.guitar, { F: '1,3,3,2,1,1', C: 'x,3,2,0,1,0' }); // his own choice here stays
  assert.deepEqual(store.prefs['my-b'], { fav: true });
  assert.equal(JSON.parse(backup()).app, 'picky');
  assert.throws(() => restore('{"app":"other","mine":[]}'), /Not a Picky backup/);
});

test('a backup that does not fit changes nothing, shapes included', async () => {
  const M = await import('../js/music.js');
  const { store, restore } = await open({ shapes: { guitar: {} } });
  M.setChosenShapes(store.shapes);
  disk.full = true;
  assert.throws(() => restore(JSON.stringify({ app: 'picky', mine: [{ id: 'my-z', source: 'z' }], shapes: { guitar: { F: 'x,x,3,2,1,1' } } })), /Phone full/);
  assert.deepEqual(store.mine, []);
  assert.deepEqual(store.shapes.guitar, {});
  assert.equal(M.shapeId(M.chordShape('F')), '1,3,3,2,1,1');
});

test('practice: count-in on and click off unless saved otherwise', async () => {
  assert.deepEqual((await open()).store.practice, { countIn: true, click: false });
  assert.deepEqual((await open({ practice: { countIn: false, click: 'yes', other: 1 } })).store.practice, { countIn: false, click: false });
  assert.deepEqual((await open({ practice: { click: true } })).store.practice, { countIn: true, click: true });
});
