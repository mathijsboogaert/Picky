// Every reusable piece of interface. Screens only put these together.
import { $, esc } from './dom.js';
import * as M from '../music.js';
import { illustration } from './art.js';

// ---------- Controls ----------

const ICONS = {
  back: '<path d="M15 4 7 12l8 8"/>',
  next: '<path d="m9 4 8 8-8 8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M12 20S3.5 14.8 3.5 8.9A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.5 2.4C20.5 14.8 12 20 12 20Z"/>',
  songs: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  chords: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M5 8h14M5 13h14M10 3v18M14 3v18"/><circle cx="10" cy="10.5" r="1.6" fill="currentColor"/><circle cx="14" cy="15.5" r="1.6" fill="currentColor"/>',
  tuner: '<path d="M4 16a8 8 0 0 1 16 0"/><path d="m12 16 4-6"/><circle cx="12" cy="16" r="1.6" fill="currentColor"/>',
  settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>',
};
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== false && v !== undefined && v !== null).map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`)).join(' ');
// A link when it has an href, otherwise a button.
const tap = (cls, inner, rest) => (rest.href ? `<a class="${cls}" ${attrs(rest)}>${inner}</a>` : `<button type="button" class="${cls}" ${attrs(rest)}>${inner}</button>`);

// style: main, plain, quiet or danger
export const button = (text, { style = 'plain', ...rest } = {}) => tap(`btn ${style}`, esc(text), rest);
export const iconButton = (name, label, { solid = false, ...rest } = {}) => tap(`icon ${solid ? 'solid' : ''}`, `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`, { 'aria-label': label, ...rest });
export const toggle = (text, on, rest = {}) => tap('chip', esc(text), { 'aria-pressed': String(!!on), ...rest });
export const favouriteButton = (id, on, title) => iconButton('heart', `Favourite: ${title}`, { 'data-fav': id, 'aria-pressed': String(on) });
export const select = (options, value, { cls = 'chip', ...rest } = {}) => `<select class="${cls}" ${attrs(rest)}>${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
export const segmented = (name, options, value, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${options.map(([v, t]) => `<button type="button" data-${name}="${v}" aria-pressed="${v === value}">${t}</button>`).join('')}</div>`;
export const pressOne = (pressed, all) => all.forEach((b) => b.setAttribute('aria-pressed', b === pressed));
export function stepper(name, value, lo, hi, label, text = value) {
  const side = (d, sign, end) => `<button type="button" data-step="${name}" data-d="${d}" aria-label="${label} ${d < 0 ? 'down' : 'up'}" ${end ? 'disabled' : ''}>${sign}</button>`;
  return `<div class="stepper">${side(-1, '-', value <= lo)}<output>${text}</output>${side(1, '+', value >= hi)}</div>`;
}
export const field = (label, id, value = '', rest = {}) => `<label>${label}<input class="field" id="${id}" value="${esc(value)}" ${attrs(rest)}></label>`;
export const GUITAR_UKULELE = [['guitar', 'Guitar'], ['ukulele', 'Ukulele']];

// ---------- Labels ----------

export const LEVELS = ['', 'Very easy', 'Easy', 'Medium', 'Hard', 'Very hard'];
// Songs up to a level: five steps that fill up to the chosen one. 0 is any level.
export const levelPicker = (max) => `<div class="level-pick" role="group" aria-label="Level, up to"><span class="steps">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-level="${i}" aria-pressed="${i <= max}" aria-label="Up to ${LEVELS[i]}"><i style="--i:${i}"></i></button>`).join('')}</span><span class="small" aria-live="polite">${max ? `Up to ${LEVELS[max].toLowerCase()}` : 'Any level'}</span></div>`;
export const levelTag = (n) => `<span class="level"><span class="neck" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>${LEVELS[n]}</span>`;
export const capoTag = (n) => (n ? `<span class="capo"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 0v16M6.2 0v16M9.8 0v16M13.5 0v16"/><rect y="5" width="16" height="6" rx="2"/></svg>Capo ${n}</span>` : '');

// ---------- Layout ----------

export const topBar = (title, { back = '#songs', label = 'Back to songs', after = '' } = {}) => `<header class="bar ${back ? '' : 'home'}">${back ? iconButton('back', label, { href: back }) : ''}<h1 tabindex="-1" class="${title.length > 22 ? 'long' : ''}">${esc(title)}</h1>${after}</header>`;
// title, hint and control are HTML
// The bar at the bottom of the main screens: songs, chords and tuner.
const TABS = [['songs', 'Songs'], ['chords', 'Chords'], ['tuner', 'Tuner']];
export const tabBar = (here) => `<nav class="tabs" aria-label="Main">${TABS.map(([id, text]) => `<a href="#${id}" ${id === here ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${text}</a>`).join('')}</nav>`;
export const settingRow = (title, hint, control, cls = '') => `<div class="set ${cls}"><div>${title}${hint ? `<p class="small">${hint}</p>` : ''}</div>${control}</div>`;
export const notice = ([title, text]) => `<div class="notice" role="alert"><h2>${title}</h2><p>${text}</p></div>`;
export const emptyState = (title, text, action = '', drawing = '') => `<div class="empty">${illustration(drawing)}<h2>${title}</h2><p>${text}</p>${action}</div>`;

const MIC_HELP = {
  missing: ['No microphone found', 'Connect one, then try again.'],
  unsupported: ['No microphone here', 'This browser cannot use the microphone. Open Picky in Safari or Chrome.'],
  denied: ['The microphone is blocked', 'Allow the microphone for this app in your phone or browser settings, then try again.'],
  failed: ['The microphone did not start', 'Close other apps that use it, then try again.'],
};
export const micHelp = (code) => MIC_HELP[code] ?? MIC_HELP.failed;

// The panel that slides over a screen.
const dialog = $('#sheet');
export const sheet = {
  open(title, html) {
    const top = dialog.open ? dialog.scrollTop : 0;
    dialog.innerHTML = `<div class="panel"><header><h2 id="sheet-title">${esc(title)}</h2>${button('Done', { style: 'quiet', 'data-close': true })}</header>${html}</div>`;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = top;
    return $('.panel', dialog);
  },
  close() { if (dialog.open) dialog.close(); },
};
dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) sheet.close(); });

// An album cover, or an empty square of the same size while there is none.
export const coverArt = (c, cls = '') => (c ? `<img class="cover ${cls}" src="${esc(c.art)}" alt="" loading="lazy" decoding="async">` : `<span class="cover none ${cls}" aria-hidden="true"></span>`);

// ---------- Chords ----------

// A chord as a coloured tile. The root is large and the rest small, so every
// tile has the same size and every root sits in the same place.
// kind: '' (above words), 'mid', 'big', 'strum down' or 'strum up'
export function chordTile(name, kind = '', rest = null) {
  const k = M.chordLook(name);
  const cls = ['tile', k.pc === null ? '' : `root-${k.pc}`, k.shade, kind, k.root.length > 2 ? 'root3' : '', k.extra.length > 4 ? 'extra5' : ''].filter(Boolean).join(' ');
  const inner = `<b>${esc(k.root)}</b>${k.extra ? `<small>${esc(k.extra)}</small>` : ''}`;
  return rest ? tap(cls, inner, { 'aria-label': name, ...rest }) : `<i class="${cls}">${inner}</i>`;
}
const REST = '<i class="rest"></i>';
const direction = (slot) => (slot === 'D' ? 'down' : 'up');
export const strumArrow = (name, slot) => (slot === '-' ? REST : chordTile(name, `strum ${direction(slot)}`));
export const plainArrow = (slot) => (slot === '-' ? REST : `<i class="tile strum ${direction(slot)} plain"></i>`);
// Counting eighth notes: 1 & 2 & or, in 6/8, 1 2 3 4 5 6.
export const countLabel = (i, time) => (time?.endsWith('/8') ? i + 1 : i % 2 ? '&amp;' : i / 2 + 1);

export function chordDiagram(name, inst, shape = M.chordShape(name, inst)) {
  if (!shape) return '';
  const n = shape.frets.length;
  const held = shape.frets.filter((f) => f);
  const base = Math.max(0, ...held) > 4 ? Math.min(...held) : 1;
  const gap = n === 6 ? 12 : 17;
  const x = (i) => 40 - ((n - 1) * gap) / 2 + i * gap;
  const y = (f) => 14 + (f - base) * 17 + 8.5;
  const grid = shape.frets.map((_, i) => `<path d="M${x(i)} 14v68"/>`).join('') + [0, 1, 2, 3, 4].map((i) => `<path d="M${x(0)} ${14 + i * 17}H${x(n - 1)}"/>`).join('');
  const nut = base === 1 ? `<path class="nut" d="M${x(0) - 1} 13H${x(n - 1) + 1}"/>` : `<text class="fret" x="${x(0) - 7}" y="27">${base}</text>`;
  const barre = shape.barre ? `<path class="barre" d="M${x(shape.barre.from)} ${y(shape.barre.fret)}H${x(shape.barre.to)}"/>` : '';
  const string = (f, i) => {
    if (f === null) return `<path class="mark" d="M${x(i) - 3} 3l6 6m0-6-6 6"/>`;
    if (f === 0) return `<circle class="mark" cx="${x(i)}" cy="6" r="3"/>`;
    const finger = shape.fingers[i] ? `<text class="finger" x="${x(i)}" y="${y(f) + 3.4}">${shape.fingers[i]}</text>` : '';
    return `<circle class="dot" cx="${x(i)}" cy="${y(f)}" r="6.2"/>${finger}`;
  };
  const words = shape.frets.map((f) => (f === null ? 'muted' : f || 'open')).join(', ');
  return `<svg class="diagram" viewBox="${base > 1 ? '-4 0 82 86' : '2 0 76 86'}" role="img" aria-label="${esc(name)} shape: ${words}"><g>${grid}</g>${nut}${barre}${shape.frets.map(string).join('')}</svg>`;
}
// One picked note: a dot on its string with the fret inside, in the chord's colour.
// strings: how many, top row is the thinnest. Returns the dots for one eighth note.
export function pickDots(name, inst, slot) {
  if (slot === '-') return '<i class="rest"></i>';
  const shape = M.chordShape(name, inst);
  const n = inst === 'ukulele' ? 4 : 6;
  const k = M.chordLook(name);
  const frets = shape?.frets ?? [];
  const bass = frets.findIndex((f) => f !== null);
  const wanted = slot === 'B' ? [n - bass] : slot.split('+').map(Number);
  const dots = wanted.map((s) => ({ s, f: frets[n - s] })).filter(({ f }) => f !== null && f !== undefined);
  return `<i class="pluck">${dots.map(({ s, f }) => `<b class="tile root-${k.pc} ${k.shade}" style="--row:${s - 1}">${f}</b>`).join('')}</i>`;
}
export const pickLabel = (slot) => (slot === '-' ? 'rest' : slot === 'B' ? 'bass note' : `string ${slot.replace('+', ' and ')}`);

// A pasted tab, drawn: strings as lines and every fret number in a dot.
export function tabDrawing(lines) {
  const rows = lines.map((l) => /^\s*([A-Ga-g][#b]?)?\s*[|:]?(.*)$/.exec(l)).map((m) => ({ name: m[1] ?? '', body: m[2] }));
  const width = Math.max(...rows.map((r) => r.body.length));
  const x = (c) => 28 + c * 8.5;
  const y = (r) => 12 + r * 18;
  let g = rows.map((r, i) => `<text class="name" x="4" y="${y(i) + 4}">${esc(r.name)}</text><path class="string" d="M24 ${y(i)}H${x(width)}"/>`).join('');
  rows.forEach((r, i) => {
    for (const m of r.body.matchAll(/\d+|[hpbr/\\~x]|\|/g)) {
      const c = m.index + m[0].length / 2;
      if (m[0] === '|') { if (i === 0) g += `<path class="barline" d="M${x(c)} ${y(0)}V${y(rows.length - 1)}"/>`; }
      else if (/\d/.test(m[0])) g += `<circle cx="${x(c)}" cy="${y(i)}" r="${m[0].length > 1 ? 8.5 : 7.5}"/><text x="${x(c)}" y="${y(i) + 4}">${m[0]}</text>`;
      else g += `<text class="mark" x="${x(c)}" y="${y(i) - 4}">${esc(m[0])}</text>`;
    }
  });
  return `<div class="tab-drawing"><svg viewBox="0 0 ${x(width) + 6} ${y(rows.length - 1) + 12}" style="width:${x(width) + 6}px" role="img" aria-label="Tab">${g}</svg></div>`;
}

export const chordCard = (name, inst) => `${chordTile(name)}${chordDiagram(name, inst)}`;
