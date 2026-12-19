import test from 'node:test';
import assert from 'node:assert/strict';

// Just enough of a page for the components to load.
const el = { addEventListener() {}, setAttribute() {}, querySelector: () => null };
globalThis.document = { querySelector: () => el, querySelectorAll: () => [] };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { barGrid, beatDots, restRow, quietLinks } = await import('../js/ui/components.js');

const ev = (list) => list.map(([name, beats], i) => ({ event: { name, beats }, i }));
const columns = (html) => [...html.matchAll(/class="bar-chord[^"]*" style="grid-column:(\d+) \/ (\d+)"><button[^>]*aria-label="([^"]+)"/g)].map((m) => [m[3], +m[1], +m[2]]);
const dots = (html) => [...html.matchAll(/<span class="beat-dots"[^>]*>(.*?)<\/span>/g)].map((m) => [...m[1].matchAll(/<i class="(on)?"/g)].map((d) => (d[1] ? 1 : 0)).join(''));

test('a bar of chords: each tile starts on its beat and spans its beats', () => {
  const html = barGrid(ev([['D', 2], ['Dsus4', 1], ['D', 1]]), '4/4');
  assert.deepEqual(columns(html), [['D', 1, 3], ['Dsus4', 3, 4], ['D', 4, 5]]);
  assert.deepEqual(dots(html), ['1111']);
  assert.equal((html.match(/class="bar-grid"/g) ?? []).length, 1);
});

test('two bars to a row; a chord that runs on starts the next row again', () => {
  const html = barGrid(ev([['G', 4], ['C', 2], ['D', 4], ['G', 6]]), '4/4');
  const rows = html.split('class="bar-grid"').slice(1);
  assert.equal(rows.length, 2);
  assert.deepEqual(columns(rows[0]), [['G', 1, 5], ['C', 5, 7], ['D', 7, 9]]);
  assert.deepEqual(columns(rows[1]), [['D', 1, 3], ['G', 3, 9]]);
  assert.match(rows[1], /tabindex="-1"/); // the repeat is not a second stop for the keyboard
});

test('beats without a chord are silent; 3/4 and 6/8 bars have their own beats', () => {
  assert.deepEqual(dots(barGrid(ev([['F', 4], ['C', 2]]), '4/4')), ['1111', '1100']);
  assert.deepEqual(dots(barGrid(ev([['G', 3], ['D', 3]]), '3/4')), ['111', '111']);
  assert.deepEqual(dots(barGrid(ev([['A', 3]]), '6/8')), ['111']);
  assert.equal(beatDots([true, false]), '<span class="beat-dots" aria-hidden="true"><i class="on"></i><i class=""></i></span>');
});

test('a rest is one bar of silence and says how long', () => {
  const html = restRow(12, '4/4', { 'data-i': 3 });
  assert.deepEqual(dots(html), ['0000']);
  assert.match(html, /Rest, <span class="num">12<\/span> bars/);
  assert.match(restRow(1, '4/4'), /Rest, <span class="num">1<\/span> bar</);
});

test('quiet links: each [word] becomes the next link', () => {
  const html = quietLinks('No words yet. [Add the words] or [find the lyrics].', [{ href: '#words/x' }, { href: 'https://a.example/?q=a&b', target: '_blank' }]);
  assert.equal(html, '<p class="quiet-links">No words yet. <a class="quiet-link" href="#words/x">Add the words</a> or <a class="quiet-link" href="https://a.example/?q=a&#38;b" target="_blank">find the lyrics</a>.</p>');
});

test('a chord tied over a bar line has its name in the larger part', () => {
  const html = barGrid(ev([['D', 2], ['Dsus4', 1], ['D', 3], ['Dsus4', 1], ['D', 1]]), '4/4');
  // D on beats 4 to 6: one beat before the line, two after.
  assert.match(html, /grid-column:4 \/ 7"><button type="button" class="[^"]*" aria-label="D" data-i="2" style="padding-left:33.3%"/);
  assert.doesNotMatch(barGrid(ev([['G', 4], ['C', 4]]), '4/4'), /padding/);
});
