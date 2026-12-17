// Draws a song: words with chords above them, or strumming in bars.
import { esc } from './dom.js';
import { strumsFor, beatsInBar } from '../chordpro.js';
import { chordTile, strumArrow, countLabel } from './components.js';

const directions = (slots) => slots.filter((s) => s !== '-').map((s) => (s === 'D' ? 'down' : 'up')).join(' ');

// One chord above a word: a tile, or its strums as arrows.
function chordAbove(event, i, pattern) {
  if (!pattern) return chordTile(event.name, '', { 'data-i': i });
  const { slots, times } = strumsFor(event, pattern);
  const more = times > 1 ? `<b class="times">x${times}</b>` : '';
  return `<button type="button" class="strums" data-i="${i}" aria-label="${esc(event.name)}, strum ${directions(slots)}${times > 1 ? `, ${times} times` : ''}">${slots.map((s) => strumArrow(event.name, s)).join('')}${more}</button>`;
}

// Words and chords. Chords stay glued to their syllable when a line wraps.
function wordLine(line, li, eventAt, pattern) {
  const words = [[]];
  const hasChords = line.parts.some((p) => p.chord);
  line.parts.forEach((part, pi) => {
    part.text.split(/(?<=\s)(?=\S)/).forEach((text, k) => {
      words.at(-1).push({ text, hit: k ? null : eventAt(li, pi) });
      if (/\s$/.test(text)) words.push([]);
    });
  });
  const syllable = ({ text, hit }) => `<span class="syllable">${hit ? chordAbove(hit.event, hit.i, pattern) : hasChords && !line.bare ? '<i class="no-chord"></i>' : ''}<span class="text">${esc(text)}</span></span>`;
  return `<div class="line ${line.bare ? 'bare' : ''}" data-l="${li}">${words.filter((w) => w.length).map((w) => `<span class="word">${w.map(syllable).join('')}</span>`).join('')}</div>`;
}

// Without words there is room to think in bars: one bar per row and every
// eighth note equally wide, so the spacing is the rhythm.
function barLine(events, li, pattern, time, withCount) {
  const size = pattern.length;
  const cells = events.flatMap(({ event, i }) => strumsFor(event, pattern, true).slots.map((slot, k) => ({ slot, k, i, name: event.name })));
  const cell = (c) => `<button type="button" class="cell" data-i="${c.i}" ${c.k ? 'tabindex="-1"' : ''} aria-label="${esc(c.name)} ${c.slot === '-' ? 'rest' : directions([c.slot])}">${strumArrow(c.name, c.slot)}</button>`;
  const rows = [];
  for (let k = 0; k < cells.length; k += size) rows.push(`<div class="bar-row">${cells.slice(k, k + size).map(cell).join('')}</div>`);
  const count = withCount ? `<div class="bar-row count" aria-hidden="true">${pattern.map((_, k) => `<span>${countLabel(k, time)}</span>`).join('')}</div>` : '';
  return `<div class="line bars" data-l="${li}" style="--slots:${size}">${count}${rows.join('')}</div>`;
}

// pattern: the strumming pattern, or null to show plain chords.
export function sheetMusic({ song, events, pattern }) {
  const time = song.meta.time;
  const index = new Map(events.map((event, i) => [`${event.line}.${event.part}`, { event, i }]));
  const eventAt = (li, pi) => index.get(`${li}.${pi}`) ?? null;
  let counted = false;
  return song.lines.map((line, li) => {
    switch (line.type) {
      case 'section': counted = false; return `<h2>${esc(line.text)}</h2>`;
      case 'note': return `<p class="note">${esc(line.text)}</p>`;
      case 'tab': return `<pre class="tab">${esc(line.text)}</pre>`;
      case 'gap': return '<div class="gap"></div>';
      case 'rest': {
        const at = eventAt(li, 0);
        return at ? `<div class="line" data-l="${li}"><button type="button" class="wait" data-i="${at.i}">Wait ${Math.round(line.beats / beatsInBar(time))} bars</button></div>` : '';
      }
      default: {
        const own = line.parts.map((_, pi) => eventAt(li, pi)).filter(Boolean);
        if (!pattern || !line.bare || !own.length) return wordLine(line, li, eventAt, pattern);
        const html = barLine(own, li, pattern, time, !counted);
        counted = true;
        return html;
      }
    }
  }).join('');
}
