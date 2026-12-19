// Draws a song: words with chords above them, or strumming or picking in bars.
import { esc } from './dom.js';
import { strumsFor, beatsInBar } from '../chordpro.js';
import { chordTile, strumArrow, countLabel, pickDots, pickLabel, tabDrawing, barGrid, restRow, sectionHeading } from './components.js';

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

// Strumming in bars: one bar per row and every eighth note equally wide, so
// the spacing is the rhythm. Words go under the bar, from where their chord starts.
function barLine(line, events, li, play, time, withCount, across = 2) {
  const { pattern, kind, inst } = play;
  const size = pattern.length;
  const cells = events.flatMap(({ event, i }) => strumsFor(event, pattern, true).slots.map((slot, k) => ({ slot, k, i, name: event.name })));
  const pick = kind === 'pick';
  const cell = (c) => `<button type="button" class="cell ${pick ? 'pick' : ''}" data-i="${c.i}" ${c.k ? 'tabindex="-1"' : ''} aria-label="${esc(c.name)} ${pick ? pickLabel(c.slot) : c.slot === '-' ? 'rest' : directions([c.slot])}">${pick ? pickDots(c.name, inst, c.slot) : strumArrow(c.name, c.slot)}</button>`;
  // A chord in the middle of a word: the rest of that word stays with its start.
  const texts = events.map(({ event }, n) => (n ? '' : line.parts.filter((p) => !p.chord).map((p) => p.text).join('')) + line.parts[event.part].text);
  for (let n = 1; n < texts.length; n++) {
    if (/\S$/.test(texts[n - 1]) && /^\S/.test(texts[n])) {
      const [piece] = texts[n].match(/^\S+/);
      texts[n - 1] += piece;
      texts[n] = texts[n].slice(piece.length);
    }
  }
  // Several chords on one word: the word goes under the first of them.
  for (let n = texts.length - 1; n > 0; n--) {
    if (!texts[n - 1] && texts[n].trim()) { texts[n - 1] = texts[n]; texts[n] = ''; }
  }
  const words = new Map(events.map(({ i }, n) => [i, texts[n]]));
  // Two bars on a row, so more of the song is in view. A part where every line
  // is one bar keeps one bar per row: an empty second bar would read as a pause.
  const width = size * across;
  const rows = [];
  for (let k = 0; k < cells.length; k += width) {
    const bar = cells.slice(k, k + width);
    const starts = bar.map((c, col) => (c.k === 0 ? col : -1)).filter((col) => col >= 0);
    const text = starts.map((col, n) => {
      const said = words.get(bar[col].i)?.trim();
      return said ? `<span style="grid-column:${col + 1} / ${(starts[n + 1] ?? width) + 1}">${esc(said)}</span>` : '';
    }).join('');
    const names = pick ? `<div class="bar-row chord-row">${starts.map((col, n) => `<span style="grid-column:${col + 1} / ${(starts[n + 1] ?? width) + 1}">${chordTile(bar[col].name)}</span>`).join('')}</div>` : '';
    rows.push(`${names}<div class="bar-row ${pick ? `strings s${inst === 'ukulele' ? 4 : 6}` : ''}">${bar.map(cell).join('')}</div>${text && !line.bare ? `<div class="bar-row lyrics">${text}</div>` : ''}`);
  }
  const count = withCount ? `<div class="bar-row count" aria-hidden="true">${Array.from({ length: width }, (_, k) => `<span>${countLabel(k % size, time)}</span>`).join('')}</div>` : '';
  return `<div class="line bars ${pick ? 'picking' : ''}" data-l="${li}" style="--slots:${width}">${count}${rows.join('')}</div>`;
}

// play: { kind: 'strum' or 'pick', pattern, inst }, or null to show plain chords.
// It can also be a function of the style lines so far ({ view, strum, pick }),
// for a song that mixes picking and strumming.
export function sheetMusic({ song, events, play }) {
  let style = {};
  const playNow = () => (typeof play === 'function' ? play(style) : play);
  const time = song.meta.time;
  const index = new Map(events.map((event, i) => [`${event.line}.${event.part}`, { event, i }]));
  const eventAt = (li, pi) => index.get(`${li}.${pi}`) ?? null;
  let counted = false;
  // Bars per row for the part starting at a line: 2, or 1 when no line in it is longer.
  const barsOf = (li) => {
    const now = playNow();
    if (!now) return 2;
    for (let k = li; k < song.lines.length; k++) {
      const l = song.lines[k];
      if (k > li && ['section', 'style'].includes(l.type)) break;
      if (l.type !== 'line' && l.parts === undefined) continue;
      const own = (l.parts ?? []).map((_, pi) => eventAt(k, pi)).filter(Boolean);
      const slots = own.reduce((sum, { event }) => sum + strumsFor(event, now.pattern, true).slots.length, 0);
      if (slots > now.pattern.length) return 2;
    }
    return 1;
  };
  let across = null;
  return song.lines.map((line, li) => {
    switch (line.type) {
      case 'section': counted = false; return sectionHeading(line.text, li);
      case 'style': style = { ...style, [line.key]: line.value }; counted = false; return '';
      // A swing hint only matters where strums are drawn.
      case 'note': return /^swing/i.test(line.text) && playNow()?.kind !== 'strum' ? '' : `<p class="note">${esc(line.text)}</p>`;
      case 'tab': {
        if (song.lines[li - 1]?.type === 'tab') return '';
        let end = li;
        while (song.lines[end + 1]?.type === 'tab') end++;
        return tabDrawing(song.lines.slice(li, end + 1).map((l) => l.text).filter((t) => t.trim()));
      }
      case 'gap': return '<div class="gap"></div>';
      case 'rest': {
        const at = eventAt(li, 0);
        const bars = Math.round(line.beats / beatsInBar(time));
        // A chart in Chords shows a rest as a bar of silence.
        if (!playNow()) return `<div class="line timed" data-l="${li}">${restRow(bars, time, at ? { 'data-i': at.i } : { disabled: true })}</div>`;
        return at ? `<div class="line" data-l="${li}"><button type="button" class="wait" data-i="${at.i}">Wait ${bars} bars</button></div>` : '';
      }
      default: {
        const own = line.parts.map((_, pi) => eventAt(li, pi)).filter(Boolean);
        const now = playNow();
        // A chart line without words shows its timing: bars and beats.
        if (!now && line.bare && own.length) return `<div class="line timed" data-l="${li}">${barGrid(own, time)}</div>`;
        if (!now || !own.length) return wordLine(line, li, eventAt, null);
        if (!counted || across === null) across = barsOf(li);
        const html = barLine(line, own, li, now, time, !counted, across);
        counted = true;
        return html;
      }
    }
  }).join('');
}
