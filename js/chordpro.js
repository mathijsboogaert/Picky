// Song files (ChordPro) and pasted chord sheets.
import { parseChord } from './music.js';

const SECTION = { sov: 'Verse', start_of_verse: 'Verse', soc: 'Chorus', start_of_chorus: 'Chorus', sob: 'Bridge', start_of_bridge: 'Bridge' };
const META = { t: 'title', st: 'artist', subtitle: 'artist', composer: 'artist' };

// Returns { meta, lines }. A line is one of:
//   { type: 'section', text }  { type: 'note', text }  { type: 'tab', text }  { type: 'gap' }
//   { type: 'rest', beats }  a stretch without guitar
//   { type: 'style', key, value }  from here on: view, strum or pick (mixing in one song)
//   { type: 'line', parts: [{ chord, text }], bare }   bare = chords without words
export function parseSong(source) {
  const meta = {};
  const lines = [];
  let inTab = false;
  let body = false; // past the title block: view, strum and pick then change the style from there
  for (const raw of source.replace(/\r/g, '').split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('#')) continue;
    const d = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(line);
    if (d) {
      const name = d[1].toLowerCase();
      const value = d[2] ?? '';
      if (name === 'section' || SECTION[name]) body = true;
      if (body && /^(view|strum|pick)$/.test(name)) { lines.push({ type: 'style', key: name, value }); continue; }
      if (name === 'section') lines.push({ type: 'section', text: value });
      else if (SECTION[name]) lines.push({ type: 'section', text: value.replace(/^label="?(.*?)"?$/, '$1') || SECTION[name] });
      else if (name === 'rest') lines.push({ type: 'rest', beats: Math.max(1, parseFloat(value) || 4) });
      else if (name === 'c' || name === 'comment') lines.push({ type: 'note', text: value });
      else if (name === 'sot' || name === 'start_of_tab') inTab = true;
      else if (name === 'eot' || name === 'end_of_tab') inTab = false;
      else if (!/^(eo|end_of)/.test(name)) meta[META[name] ?? name] = value;
      continue;
    }
    if (line.trim()) body = true;
    if (inTab) { lines.push({ type: 'tab', text: line }); continue; }
    if (!line.trim()) { if (lines.length && lines.at(-1).type !== 'gap') lines.push({ type: 'gap' }); continue; }
    lines.push(parseLine(line));
  }
  while (lines.at(-1)?.type === 'gap') lines.pop();
  return { meta, lines };
}

// [D:2] is a D that lasts two beats. Without a number the app estimates.
function splitBeats(token) {
  const m = /^(.*?)\s*:\s*(\d+(?:\.5)?)$/.exec(token.trim());
  return m ? [m[1], +m[2]] : [token.trim(), null];
}

function parseLine(line) {
  const parts = [];
  let chord = null;
  let beats = null;
  let from = 0;
  const re = /\[([^\]]+)\]/g;
  let m;
  while ((m = re.exec(line))) {
    const text = line.slice(from, m.index);
    if (text || chord) parts.push({ chord, text, beats });
    [chord, beats] = splitBeats(m[1]);
    from = re.lastIndex;
  }
  parts.push({ chord, text: line.slice(from), beats });
  const bare = parts.some((p) => p.chord) && parts.every((p) => !/[\p{L}\p{N}]/u.test(p.text));
  return { type: 'line', parts, bare };
}

export const chordNames = (song) => song.lines.flatMap((l) => (l.type === 'line' ? l.parts.map((p) => p.chord).filter((c) => c && parseChord(c)) : []));
export const chordsPerLine = (song) => {
  const n = song.lines.filter((l) => l.type === 'line' && l.parts.some((p) => p.chord)).length;
  return n ? chordNames(song).length / n : 0;
};

// ---------- Pasted sheets: chords on their own line above the words ----------

const FILLER = /^(\||\|\||:?\|:?|-|–|%|\.|\/|\(?x\d+\)?|\(?\d+x\)?|N\.?C\.?)$/i;
const isChordToken = (t) => parseChord(t.replace(/[()*,|]/g, '')) !== null;
function isChordLine(line) {
  const tokens = line.trim().split(/\s+/).filter(Boolean);
  const chords = tokens.filter(isChordToken).length;
  // "A" alone can be a word, but a whole line of chord names is not a sentence.
  return chords > 0 && tokens.every((t) => isChordToken(t) || FILLER.test(t));
}
const isTabLine = (line) => /^\s*[A-Ga-g]?[#b]?\s*[|:].*-{3,}/.test(line);
const HEAD = /^\s*\[?\s*((?:verse|chorus|bridge|intro|outro|pre-?\s?chorus|post-?\s?chorus|solo|interlude|instrumental|break|hook|refrain|coda|ending|couplet|refrein|brug|tussenspel)\b[^\]]{0,24}?)\s*\]?\s*:?\s*$/i;

function merge(chordLine, words) {
  let out = '';
  let last = 0;
  const re = /\S+/g;
  let m;
  const text = words.padEnd(chordLine.length);
  while ((m = re.exec(chordLine))) {
    const name = m[0].replace(/[()*,|]/g, '');
    if (!parseChord(name)) continue;
    out += `${text.slice(last, m.index)}[${name}]`;
    last = m.index;
  }
  return (out + text.slice(last)).trimEnd();
}

const HEADER_LINE = /^\s*\{(title|t|artist|st|subtitle|composer|key|capo|tempo|instrument|level|tuning|time|strum|pick|view|apple|cover|lyrics)\s*:/i;

// Turns a pasted sheet into ChordPro. ChordPro input passes through untouched.
export function importSheet(source) {
  const meta = {};
  const text = source.replace(/\r/g, '').replace(/\t/g, '    ').replace(/\u00a0/g, ' ').replace(/\[\/?(?:ch|tab)\]/gi, '');
  if (/^\s*\{[a-z_]+\s*[:}]/im.test(text)) {
    const parsed = parseSong(text);
    return { meta: parsed.meta, body: stripHead(text) };
  }
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const info = /^\s*(capo|key|tuning|tempo|bpm|title|artist)\s*(?:on|:|=)?\s*(.+)$/i.exec(line);
    if (info && !isChordLine(line) && (/[:=]/.test(line) || /^\s*capo\b/i.test(line)) && line.length < 60) {
      const k = info[1].toLowerCase() === 'bpm' ? 'tempo' : info[1].toLowerCase();
      const num = /\d+/.exec(info[2]);
      if (k === 'capo') meta.capo = /\bno\b/i.test(line) || !num ? '0' : num[0];
      else if (k === 'tempo') { if (num) meta.tempo = num[0]; }
      else if (k === 'key') { const c = /[A-G][#b]?m?/.exec(info[2]); if (c) meta.key = c[0]; }
      else meta[k] = info[2].trim();
      continue;
    }
    const head = HEAD.exec(line);
    if (head) { out.push(`{section: ${head[1].trim()}}`); continue; }
    if (isTabLine(line)) {
      out.push('{start_of_tab}');
      while (i < lines.length && isTabLine(lines[i])) out.push(lines[i++].trimEnd());
      out.push('{end_of_tab}');
      i--;
      continue;
    }
    if (isChordLine(line)) {
      const next = lines[i + 1] ?? '';
      if (next.trim() && !/(^|\s)\(?(x\d+|\d+x)\)?\s*$/i.test(line) && !isChordLine(next) && !HEAD.test(next) && !isTabLine(next)) { out.push(merge(line, next)); i++; }
      else out.push(line.trim().split(/\s+/).map((t) => t.replace(/[()*,|]/g, '')).filter((t) => parseChord(t)).map((t) => `[${t}]`).join(' '));
      // "x4" is written out, so the page never sends you back up.
      const times = /(?:^|\s)\(?(?:x(\d+)|(\d+)x)\)?(?:\s|$)/i.exec(line);
      if (times ) for (let n = Math.min(8, +(times[1] ?? times[2])); n > 1; n--) out.push(out.at(-1));
      continue;
    }
    out.push(line);
  }
  return { meta, body: out.join('\n').replace(/\n{3,}/g, '\n\n').trim() };
}

export function toChordPro({ title, artist, instrument, capo, key, level, tempo, time, strum, pick, view, body }) {
  const head = Object.entries({ title, artist, instrument, key, capo, level, tempo, time, strum, pick, view })
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `{${k}: ${String(v).replace(/[{}\n]/g, ' ').trim()}}`);
  return `${head.join('\n')}\n\n${body.trim()}\n`;
}

// ---------- Timing ----------

export const beatsInBar = (time) => { const [n, d] = (time ?? '4/4').split('/').map(Number); return n && d ? (n * 4) / d : 4; };
const family = (c) => `${c.root}${/^(m(?!aj)|dim)/.test(c.quality) ? 'm' : ''}/${c.bass ?? ''}`;

// Every chord of the song in playing order: { name, line, part, beats, at, group }.
// `at` is the beat position inside its line. Quick variations on one chord
// (D Dsus4 D) share a group, because the ear hears them as one chord.
export function timeline(song, time = song.meta.time) {
  const bar = beatsInBar(time);
  const events = [];
  let group = -1;
  song.lines.forEach((l, line) => {
    if (l.type === 'rest' && events.length) events.push({ name: 'Rest', rest: true, line, part: 0, beats: l.beats, exact: true, at: 0, group });
    if (l.type !== 'line') return;
    const list = l.parts.map((p, part) => ({ p, part, c: p.chord && parseChord(p.chord) })).filter((x) => x.c);
    if (!list.length) {
      if (!l.bare && events.length && !events.at(-1).exact) events.at(-1).beats += 2 * bar;
      return;
    }
    const runs = [];
    for (const x of list) {
      if (runs.length && family(runs.at(-1)[0].c) === family(x.c)) runs.at(-1).push(x);
      else runs.push([x]);
    }
    const share = runs.length === 1 && !l.bare ? 2 * bar : runs.length > 4 ? bar / 2 : bar;
    let at = 0;
    for (const run of runs) {
      group++;
      run.forEach((x, i) => {
        const guess = run.length === 1 ? share : i ? 1 : Math.max(1, share - run.length + 1);
        const beats = x.p.beats ?? guess;
        events.push({ name: x.p.chord, line, part: x.part, beats, exact: x.p.beats !== null, at, group });
        at += beats;
      });
    }
  });
  return events;
}

export const parseStrum = (text, time) => {
  const size = Math.round(beatsInBar(time) * 2);
  const slots = [...(text ?? '').toUpperCase().replace(/[^DU.-]/g, '')].map((c) => (c === '.' ? '-' : c));
  if (!slots.includes('D') && !slots.includes('U')) return Array.from({ length: size }, (_, i) => (i % 2 ? '-' : 'D'));
  return Array.from({ length: size }, (_, i) => slots[i % slots.length]);
};

// The strums of one chord: slots are eighth notes, '-' is a rest. Pass whole
// to get every slot, otherwise whole bars fold into `times`.
export function strumsFor(event, pattern, whole = false) {
  const size = pattern.length;
  const total = Math.max(1, Math.round(event.beats * 2));
  const times = !whole && total > size && total % size === 0 ? total / size : 1;
  const from = Math.round(event.at * 2);
  const slots = Array.from({ length: total / times }, (_, i) => pattern[(from + i) % size]);
  if (slots.every((s) => s === '-')) slots[0] = pattern.find((s) => s !== '-') ?? 'D';
  return { slots, times };
}

// Puts the timing of a chart into a pasted version of the same song.
export function copyTiming(body, chart) {
  const a = [...body.matchAll(/\[([^\]]+)\]/g)].map((m) => parseChord(m[1]));
  const b = timeline(chart).filter((e) => e.exact && !e.rest).map((e) => ({ beats: e.beats, c: parseChord(e.name) }));
  const same = (x, y) => x && x.root === y.root && /^m(?!aj)/.test(x.quality) === /^m(?!aj)/.test(y.quality) ? (x.quality === y.quality ? 2 : 1) : 0;
  const t = Array.from({ length: a.length + 1 }, () => new Float64Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    const m = same(a[i], b[j].c);
    t[i][j] = Math.max(t[i + 1][j], t[i][j + 1], m ? m + t[i + 1][j + 1] : 0);
  }
  const beats = new Map();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const m = same(a[i], b[j].c);
    if (m && t[i][j] === m + t[i + 1][j + 1]) beats.set(i++, b[j++].beats);
    else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  let n = -1;
  return body.replace(/\[([^\]:]+)\]/g, (whole, name) => (beats.has(++n) ? `[${name}:${beats.get(n)}]` : whole));
}

// The song without its title block, for the edit box.
// Style lines inside the song (a {view: pick} under a section) stay.
export const stripHead = (source) => {
  let body = false;
  return source.split('\n').filter((l) => {
    if (/^\s*\{\s*(section|sov|soc|sob|start_of)/i.test(l) || (l.trim() && !/^\s*\{/.test(l))) body = true;
    return body || !HEADER_LINE.test(l);
  }).join('\n').trim();
};

// A pasted version gets the strumming and picking of each part of Picky's
// chart: after every section heading, the style that part has in the chart.
const STYLE = ['view', 'strum', 'pick'];
const label = (name) => (name ?? '').toLowerCase().replace(/[^a-z]/g, '');
export function carryStyles(body, chart) {
  if (!mixes(chart) || mixes(parseSong(body))) return body;
  const parts = [];
  let state = {};
  for (const l of chart.lines) {
    if (l.type === 'section') parts.push({ name: label(l.text), state: { ...state } });
    if (l.type === 'style') { state = { ...state, [l.key]: l.value }; if (parts.length) parts.at(-1).state = { ...state }; }
  }
  let from = 0;
  return body.split('\n').flatMap((line) => {
    const head = /^\s*\{section:\s*(.*?)\s*\}/.exec(line);
    if (!head) return [line];
    const name = label(head[1]);
    let k = parts.findIndex((p, i) => i >= from && p.name === name);
    if (k < 0) k = parts.findIndex((p, i) => i >= from && (p.name.startsWith(name) || name.startsWith(p.name)));
    if (k < 0) return [line];
    from = k + 1;
    return [line, ...STYLE.filter((key) => parts[k].state[key]).map((key) => `{${key}: ${parts[k].state[key]}}`)];
  }).join('\n');
}

// Does the song change between strumming, picking or chords along the way?
export const mixes = (song) => song.lines.some((l) => l.type === 'style');

// ---------- Words without chords ----------

const PLAYED_ONLY = /intro|solo|instrumental|interlude|riff|ending|outro/i;

// Puts the chords of a known song on pasted words that have none. Each sung
// section of the chart takes the next stanza of words. Its beats are shared
// out evenly over the lines, and every chord lands on the word nearest to
// when it is played. Sections without singing keep their chords as they are.
export function fitWords(words, chart) {
  const stanzas = [[]];
  for (const raw of importSheet(words).body.split('\n')) {
    const line = raw.trim();
    if (!line || /^\{section:/.test(line)) { if (stanzas.at(-1).length) stanzas.push([]); continue; }
    if (!line.startsWith('{')) stanzas.at(-1).push(line);
  }
  if (!stanzas.at(-1).length) stanzas.pop();

  const events = timeline(chart);
  const sections = [];
  chart.lines.forEach((l, li) => {
    if (l.type === 'section' || !sections.length) sections.push({ name: l.type === 'section' ? l.text : '', lines: [], events: [] });
    const s = sections.at(-1);
    if (l.type !== 'section') s.lines.push(l);
    s.events.push(...events.filter((e) => e.line === li && !e.rest));
  });

  const chord = (e) => `[${e.name}:${e.beats}]`;
  const out = [];
  let next = 0;
  for (const s of sections) {
    if (s.name) out.push(`{section: ${s.name}}`);
    const stanza = PLAYED_ONLY.test(s.name) || !s.events.length ? null : stanzas[next];
    if (!stanza) {
      for (const l of s.lines) {
        if (l.type === 'note') out.push(`{comment: ${l.text}}`);
        else if (l.type === 'rest') out.push(`{rest: ${l.beats}}`);
        else if (l.type === 'line') out.push(l.parts.map((p) => (p.chord ? `[${p.chord}${p.beats ? `:${p.beats}` : ''}]` : '') + p.text).join(''));
      }
      if (!PLAYED_ONLY.test(s.name) && s.lines.some((l) => l.type === 'rest')) next++;
      out.push('');
      continue;
    }
    next++;
    const total = s.events.reduce((a, e) => a + e.beats, 0);
    const per = total / stanza.length;
    const placed = stanza.map((text) => ({ words: text.split(/\s+/), at: [] }));
    let beat = 0;
    for (const e of s.events) {
      const row = Math.min(stanza.length - 1, Math.floor(beat / per + 1e-9));
      const { words, at } = placed[row];
      let w = Math.min(words.length - 1, Math.round(((beat - row * per) / per) * words.length));
      while (at[w] && w < words.length - 1) w++;
      at[w] = (at[w] ?? '') + chord(e);
      beat += e.beats;
    }
    for (const { words, at } of placed) out.push(words.map((word, i) => (at[i] ?? '') + word).join(' '));
    out.push('');
  }
  for (; next < stanzas.length; next++) out.push(...stanzas[next], '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- A chord sheet as a map for the words ----------

const sameChord = (x, y) => (x && y && x.root === y.root && /^m(?!aj)/.test(x.quality) === /^m(?!aj)/.test(y.quality) ? (x.quality === y.quality ? 2 : 1) : 0);

// Keeps the chart's chords and timing, and uses the pasted sheet only to know
// where they go in the words. Pasted chords are matched to the chart in order.
// A chart chord the sheet leaves out stays with the chord before it.
// Returns { body, matched, total } (pasted chords found in the chart), or null
// when too little matches.
export function keepChartChords(body, chart) {
  const pieces = body.split(/(\[[^\]]+\])/);
  const pasted = pieces.map((p, k) => (k % 2 ? parseChord(p.slice(1, -1).replace(/:.*$/, '')) : null));
  const at = pasted.map((c, k) => (c ? k : -1)).filter((k) => k >= 0);
  const events = timeline(chart).filter((e) => !e.rest);
  // Where each chord is: its section, and whether it sits above words.
  const label = (name) => (name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sectionOf = (li) => chart.lines.slice(0, li + 1).findLast((l) => l.type === 'section')?.text;
  const chartSide = events.map((e) => ({ c: parseChord(e.name), section: label(sectionOf(e.line)), played: PLAYED_ONLY.test(sectionOf(e.line) ?? '') }));
  let offset = 0;
  let section = '';
  const sheetSide = pieces.map((p, k) => {
    const start = offset;
    offset += p.length;
    if (k % 2 === 0) { const heads = [...p.matchAll(/\{section:\s*([^}]*)\}/g)]; if (heads.length) section = label(heads.at(-1)[1]); return null; }
    const line = body.slice(body.lastIndexOf('\n', start) + 1, (body.indexOf('\n', start) + 1 || body.length + 1) - 1);
    return { c: pasted[k], section, sung: /\p{L}{2,}/u.test(line.replace(/\[[^\]]*\]/g, '')) };
  });
  const a = at.map((k) => sheetSide[k]);
  const b = chartSide;
  const fits = (x, y) => {
    if (x.sung && y.played) return 0;
    if (x.section && y.section && !x.section.startsWith(y.section) && !y.section.startsWith(x.section)) return 0;
    return sameChord(x.c, y.c);
  };
  const t = Array.from({ length: a.length + 1 }, () => new Float64Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    const m = fits(a[i], b[j]);
    t[i][j] = Math.max(t[i + 1][j], t[i][j + 1], m ? m + t[i + 1][j + 1] : 0);
  }
  const pairs = [];
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const m = fits(a[i], b[j]);
    if (m && t[i][j] === m + t[i + 1][j + 1]) pairs.push([at[i++], j++]);
    else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  if (pairs.length < Math.min(3, at.length) || pairs.length < at.length * 0.6) return null;
  const write = (from, to) => events.slice(from, to).map((e) => `[${e.name}:${e.beats}]`).join('');
  // Whole chart lines from event `from` up to (not into) chart line `stop`,
  // for the parts the sheet does not cover, such as an intro or the rest of the song.
  const rows = (from, stop = Infinity, start = events[from]?.line ?? Infinity) => {
    const lines = [];
    let section = null;
    for (let li = start; li < Math.min(stop, chart.lines.length); li++) {
      const l = chart.lines[li];
      if (l.type === 'section') section = l.text;
      const own = events.filter((e, i) => i >= from && e.line === li);
      if (!own.length) continue;
      if (section !== null) { lines.push('', `{section: ${section}}`); section = null; }
      lines.push(own.map((e) => `[${e.name}:${e.beats}]`).join(' '));
    }
    return lines.join('\n');
  };
  const out = pieces.map((p, k) => (k % 2 ? '' : p));
  const first = pairs[0][1];
  const lead = events.findIndex((e) => e.line === events[first].line);
  // A chart chord the sheet leaves out is played after the one before it.
  pairs.forEach(([k, j], n) => { out[k] = write(n ? j : lead, pairs[n + 1]?.[1] ?? j + 1); });
  const last = pairs.at(-1)[1];
  let end = last + 1;
  while (end < events.length && events[end].line === events[last].line) end++;
  out[pairs.at(-1)[0]] += write(last + 1, end);
  const before = lead ? rows(0, events[first].line, 0) : '';
  const after = end < events.length ? rows(end) : '';
  const merged = [before, out.join(''), after].filter(Boolean).join('\n\n');
  return { body: merged.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim(), matched: pairs.length, total: at.length };
}

// ---------- Picking ----------

// One bar of picking in eighth notes. Each slot is B (the bass note of the
// chord), a string number counted from the thinnest (1), two strings at once
// such as 1+3, or - for nothing.
const PICK_DEFAULT = {
  guitar: { 8: 'B 3 2 1 2 3 2 1', 6: 'B 3 2 1 2 3' },
  ukulele: { 8: '4 3 2 1 2 3 2 1', 6: '4 3 2 1 2 3' },
};
export function parsePick(text, time, inst = 'guitar') {
  const size = Math.round(beatsInBar(time) * 2);
  const strings = inst === 'ukulele' ? 4 : 6;
  const ok = (t) => t === '-' || t === 'B' || t.split('+').every((n) => +n >= 1 && +n <= strings);
  let slots = (text ?? '').toUpperCase().replace(/\./g, '-').split(/\s+/).filter((t) => t && ok(t));
  if (!slots.some((t) => t !== '-')) slots = (PICK_DEFAULT[inst][size] ?? PICK_DEFAULT[inst][8]).split(' ');
  return Array.from({ length: size }, (_, i) => slots[i % slots.length]);
}
