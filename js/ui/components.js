// Every reusable piece of interface. Screens only put these together.
import { $, esc } from './dom.js';
import * as M from '../music.js';
import { illustration, waveDock } from './art.js';

// ---------- Controls ----------

// Drawn icons from the style sheet: a hand line over a light printed colour, set a little off.
// [print colour, printed shape, line]. The print colours live in tokens.css (--print-*).
const ICONS = {
  back: ['mustard', '<circle cx="11" cy="12" r="5"/>', '<path d="M14.8 4.2 Q10.6 8.4 7.2 12.1 Q11 15.8 15.2 19.8"/>'],
  next: ['mustard', '<circle cx="13" cy="12" r="5"/>', '<path d="M9.2 4.2 Q13.4 8.4 16.8 12.1 Q13 15.8 8.8 19.8"/>'],
  plus: ['green', '<circle cx="12" cy="12" r="9"/>', '<path d="M11.4 3.2 Q20.6 2.9 21 12 Q20.4 21.2 12 21 Q3 20.6 3.1 12 Q3.4 5 9.4 3.5"/><path d="M12.1 7.6 Q11.8 12 12.2 16.5M7.6 12.2 Q12 11.7 16.5 12.1"/>'],
  heart: ['tomato', '<path d="M12 20S3.5 14.8 3.5 8.9A4.6 4.6 0 0 1 12 6.5a4.6 4.6 0 0 1 8.5 2.4C20.5 14.8 12 20 12 20Z"/>', '<path d="M12 6.6 Q9.6 3.4 6.6 4.2 Q3 5.4 3.6 9.6 Q4.6 14.8 12.2 20.2 Q19.6 14.6 20.5 9.4 Q20.9 5 17 4.3 Q14 4 12 6.6Z"/>'],
  songs: ['tomato', '<ellipse cx="7" cy="18" rx="3.6" ry="3"/><ellipse cx="17" cy="15.6" rx="3.6" ry="3"/>', '<path d="M10.3 17.6 Q10.6 11 10.2 5.4 Q15.6 4.2 20.4 3.1 Q20.1 9.6 20.5 15.2"/><path d="M10.4 8.6 Q15.2 7.6 20.3 6.6"/><ellipse cx="7" cy="18" rx="3.3" ry="2.7" transform="rotate(-12 7 18)"/><ellipse cx="17.2" cy="15.4" rx="3.3" ry="2.7" transform="rotate(-12 17.2 15.4)"/>'],
  chords: ['mustard', '<rect x="5" y="4" width="14" height="16"/>', '<path d="M5.2 3.6 Q12 3.2 18.8 3.8 Q19.2 12 18.7 20.4 Q12 20.8 5.1 20.2 Q4.7 12 5.2 3.6Z"/><path d="M5 8.6 Q12 8.2 19 8.8M5.1 14 Q12 13.6 18.9 14.2M9.8 3.7 Q10.1 12 9.7 20.3M14.3 3.8 Q14 12 14.4 20.3"/><circle cx="9.9" cy="11.3" r="1.5" class="dot"/><circle cx="14.3" cy="17" r="1.5" class="dot"/>'],
  tuner: ['cobalt', '<path d="M3 17a9 9 0 0 1 18 0z"/>', '<path d="M3.4 17.2 Q3.6 8.4 12 8 Q20.4 8.3 20.7 17"/><path d="M2.8 17.3 Q12 17.6 21.2 17.1"/><path d="M12.2 17 Q13.6 13.4 16.4 10.6"/><circle cx="12.1" cy="17" r="1.4" class="dot"/>'],
  settings: ['olive', '<circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>', '<path d="M3.6 7.2 Q8 6.8 12.6 7.1M19.2 7 Q20 7.1 20.6 6.9M3.5 17.1 Q4.2 16.9 5 17.1M11.2 17 Q16 16.6 20.5 17.2"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'],
  guitar: ['mustard', '<circle cx="9.5" cy="16" r="5.5"/><circle cx="12.5" cy="11.5" r="4"/>', '<path d="M11.8 8.4 Q9.6 7.6 8.6 9.6 Q8.2 11.4 6.4 11.7 Q3 12.6 3.6 16.6 Q4.6 21 9.2 20.6 Q11.6 20.2 12.4 17.8 Q12.8 15.9 14.6 15.4 Q16.6 14.6 16 12.4"/><path d="M12.6 11.6 Q16.6 7.6 20.2 3.8"/><path d="M18.6 2.6 Q20.4 3.4 21.4 5.2"/><circle cx="10.4" cy="14.6" r="1.6"/>'],
  ukulele: ['green', '<circle cx="9" cy="16" r="5"/>', '<path d="M8.6 10.6 Q12.8 10.2 13.2 14 Q13.8 15.6 14 17.4 Q13.6 21 9.2 21 Q4.4 20.8 4.4 16.6 Q4.4 14.6 5.2 13.6 Q5.6 10.9 8.6 10.6Z"/><path d="M10.4 13.4 Q15 8.6 19.2 4.4"/><path d="M17.6 3.2 Q20 3.6 20.8 6"/><circle cx="9.2" cy="16.4" r="1.3"/>'],
  learned: ['green', '<path d="M12 2.5l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 16.9l-5.6 3 1.1-6.3L2.9 9.2l6.3-.9z"/>', '<path d="M7.4 12.6 Q9.4 14.4 10.8 16.2 Q14 10.6 17.6 6.8"/>'],
  share: ['mustard', '<rect x="5" y="10" width="14" height="11"/>', '<path d="M8.4 10.2 Q5.2 10 4.8 10.6 Q4.4 16 5 20.6 Q12 21.2 19 20.5 Q19.4 15.6 19 10.4 Q17.6 9.9 15.6 10.1"/><path d="M12.1 15 Q11.8 9 12.2 3.4M8.6 6.6 Q10.6 4.8 12.2 3.2 Q14 5 15.6 6.8"/>'],
  follow: ['orange', '<circle cx="13" cy="11" r="7.5"/>', '<path d="M8.6 9.6 Q8.4 4 13.4 3.8 Q18.6 3.8 18.6 9.4 Q18.4 12.4 16.4 14 Q14.8 15.2 14.6 17.4 Q14.2 20.6 11.4 20.6 Q9.4 20.4 8.8 18.6"/><path d="M11.4 10 Q11.4 7.2 13.6 7.1 Q15.6 7.2 15.6 9.4 Q15.4 11 13.8 11.6"/><path d="M5.6 8.4 Q4 11 5.4 13.8M3 6.6 Q0.6 11 2.8 15.6"/>'],
  auto: ['cobalt', '<rect x="5" y="3" width="13" height="18" rx="2"/>', '<path d="M5.4 3.4 Q11.6 2.8 17.6 3.3 Q18.2 12 17.7 20.6 Q11.6 21.2 5.3 20.6 Q4.8 12 5.4 3.4Z"/><path d="M8.4 7.4 Q11.2 7.2 14.4 7.5M8.4 10.6 Q10.4 10.4 12.6 10.6"/><path d="M11.6 13 Q11.5 15.6 11.7 18.6M9.2 16.2 Q10.6 17.6 11.7 18.8 Q12.9 17.5 14.2 16.2"/>'],
  capo: ['olive', '<rect x="3" y="9" width="18" height="6"/>', '<path d="M2.8 9.4 Q12 8.6 21.2 9.2 Q21.6 12 21.1 14.8 Q12 15.4 2.9 14.7 Q2.4 12 2.8 9.4Z"/><path d="M6.4 3.4 Q6.2 12 6.6 20.6M10.2 3.6 Q10.4 12 10.1 20.5M14 3.4 Q13.7 12 14.1 20.6M17.8 3.6 Q18 12 17.6 20.4"/>'],
  pick: ['orange', '<path d="M4 6c5-3.5 11-3.5 16 0-1 6-4 11-8 14-4-3-7-8-8-14z"/>', '<path d="M4.2 5.8 Q12 0.8 19.8 5.7 Q18.6 13.8 12.1 20.3 Q5.4 14 4.2 5.8Z"/>'],
  tick: ['green', '<circle cx="10" cy="14" r="6"/>', '<path d="M4.4 12.6 Q6.9 15.1 9.3 18.3 Q12.6 10.2 20.8 3.4"/>'],
  loop: ['cobalt', '<circle cx="11.6" cy="12.4" r="7"/>', '<path d="M19.6 12.4 Q19.4 19.4 12 19.7 Q4.5 19.5 4.3 12.2 Q4.5 4.7 11.6 4.4 Q14.8 4.4 17.2 6.4"/><path d="M12.9 7 Q15.2 6.8 17.4 6.6 Q17.2 4.4 17.5 2.3"/>'],
  metronome: ['mustard', '<path d="M8 4h8l4 16H4z"/>', '<path d="M8.6 3.8 Q12 3.4 15.4 3.9 Q17.6 12 19.8 20.2 Q12 20.7 4.2 20.1 Q6.4 12 8.6 3.8Z"/><path d="M11.6 17.4 Q13.8 11.8 16.8 5.6"/><circle cx="14.2" cy="10.6" r="1.7" class="dot"/>'],
  trainer: ['tomato', '<circle cx="12" cy="13.6" r="7.4"/>', '<path d="M12.3 5.9 Q19.7 6.1 19.8 13.6 Q19.6 21.1 12 21.2 Q4.4 21 4.3 13.5 Q4.5 6.3 10.6 5.9"/><path d="M9.8 2.8 Q12 2.5 14.2 2.9M12 3 Q12.1 4.4 12 5.8M12.1 13.6 Q11.9 11.3 12.1 9"/><circle cx="12.1" cy="13.6" r="1.4" class="dot"/>'],
  search: ['cobalt', '<circle cx="10.5" cy="10.5" r="6.5"/>', '<path d="M10.4 3.6 Q17.4 3.8 17.2 10.6 Q17 17.4 10.2 17.2 Q3.6 16.8 3.7 10.2 Q4 4 9.2 3.7"/><path d="M15.4 15.6 Q18 18 20.6 20.7"/>'],
};
export const drawn = (name) => { const [ink, print, line] = ICONS[name]; return `<svg class="drawn" viewBox="0 0 24 24" aria-hidden="true"><g class="print" style="fill:var(--print-${ink})" transform="translate(1.4 1.4)">${print}</g><g class="line">${line}</g></svg>`; };
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== false && v !== undefined && v !== null).map(([k, v]) => (v === true ? k : `${k}="${esc(v)}"`)).join(' ');
// A link when it has an href, otherwise a button.
const tap = (cls, inner, rest) => (rest.href ? `<a class="${cls}" ${attrs(rest)}>${inner}</a>` : `<button type="button" class="${cls}" ${attrs(rest)}>${inner}</button>`);

// style: main, plain, quiet or danger. icon: a drawn icon before the text.
export const button = (text, { style = 'plain', icon = '', ...rest } = {}) => tap(`btn ${style}${icon ? ' with-icon' : ''}`, `${icon ? drawn(icon) : ''}${esc(text)}`, rest);
export const iconButton = (name, label, { solid = false, ...rest } = {}) => tap(`icon ${solid ? 'solid' : ''}`, drawn(name), { 'aria-label': label, ...rest });
// A chip that is on or off by itself. On: filled, bold and ticked. The bold
// text is measured while off too, so the chip keeps its width.
const chipInner = (text, on) => `${on ? drawn('tick') : ''}<span data-t="${esc(text)}">${esc(text)}</span>`;
export const toggle = (text, on, rest = {}) => tap('chip check', chipInner(text, on), { 'aria-pressed': String(!!on), ...rest });
export const checkChip = toggle;
// Turns a chip, or a card on top in Choose, on or off where it stands.
export function setTicked(chip, on) {
  chip.setAttribute('aria-pressed', String(!!on));
  const tick = chip.querySelector(':scope > svg.drawn');
  if (on && !tick) chip.insertAdjacentHTML('afterbegin', drawn('tick'));
  if (!on) tick?.remove();
}export const favouriteButton = (id, on, title) => iconButton('heart', `Favourite: ${title}`, { 'data-fav': id, 'aria-pressed': String(on) });
export const select = (options, value, { cls = 'chip', ...rest } = {}) => `<select class="${cls}" ${attrs(rest)}>${options.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
// options: [value, text, icon?]
export const segmented = (name, options, value, label) => `<div class="seg" role="group" aria-label="${esc(label)}">${options.map(([v, t, icon]) => `<button type="button" data-${name}="${v}" aria-pressed="${v === value}">${icon ? drawn(icon) : ''}${t}</button>`).join('')}</div>`;
export const pressOne = (pressed, all) => all.forEach((b) => b.setAttribute('aria-pressed', b === pressed));
// small: the compact one in the stage bar, buttons 40x44 and the number 52 wide.
export function stepper(name, value, lo, hi, label, text = value, { small = false, id = '' } = {}) {
  const side = (d, sign, end) => `<button type="button" data-step="${name}" data-d="${d}" aria-label="${label} ${d < 0 ? 'down' : 'up'}" ${end ? 'disabled' : ''}>${sign}</button>`;
  return `<div class="stepper${small ? ' small' : ''}">${side(-1, '\u2212', value <= lo)}<output ${id ? `id="${id}"` : ''} aria-live="polite">${text}</output>${side(1, '+', value >= hi)}</div>`;
}
export const field = (label, id, value = '', rest = {}) => `<label>${label}<input class="field" id="${id}" value="${esc(value)}" ${attrs(rest)}></label>`;
// A chip that opens more choices and counts how many of them are on. On while any is.
export const countChip = (text, count, rest = {}) => tap(`chip check counter${count ? ' on' : ''}`, chipInner(count ? `${text} ${count}` : text, !!count), rest);
// Guitar and ukulele always show their drawn icon, wherever they can be chosen.
export const GUITAR_UKULELE = [['guitar', 'Guitar', 'guitar'], ['ukulele', 'Ukulele', 'ukulele']];
// The one instrument switch: library, Chords, Tuner and Add. both: Add and Edit
// also offer a song for both, its two icons overlapped. value can be a list:
// the library turns guitar and ukulele on and off one by one, both or one of them.
// The library's own instrument picks: guitar and ukulele each on or off, both may be on.
// Not the one-of-two switch: greyed out when off, outlined in the instrument's colour when on.
export const instrumentPicks = (on) => `<div class="inst-picks" role="group" aria-label="Show songs for">${GUITAR_UKULELE.map(([v, t, icon]) =>
  `<button type="button" class="inst-pick inst-${v}" data-inst="${v}" aria-pressed="${on.includes(v)}">${drawn(icon)}${t}</button>`).join('')}</div>`;

export function instrumentSwitch(value, { both = false } = {}) {
  const options = [...GUITAR_UKULELE, ...(both ? [['both', 'Both']] : [])];
  const on = (v) => (Array.isArray(value) ? value.includes(v) : v === value);
  const pair = `<span class="pair-icons">${drawn('guitar')}${drawn('ukulele')}</span>`;
  return `<div class="seg inst-switch${both ? ' with-both' : ''}" role="group" aria-label="Instrument">${options.map(([v, t, icon]) => `<button type="button" data-inst="${v}" aria-pressed="${on(v)}">${icon ? drawn(icon) : pair}${t}</button>`).join('')}</div>`;
}

// ---------- Labels ----------

export const LEVELS = ['', 'Very easy', 'Easy', 'Medium', 'Hard', 'Very hard'];
// Songs up to a level: five steps that fill up to the chosen one. 0 is any level.
// Difficulty is always the same small neck: five frets, the inlay dots filled up to the level.
const neck = (n, cell = (i, on) => `<i class="${on ? 'on' : ''}"></i>`) => `<span class="neck">${[1, 2, 3, 4, 5].map((i) => cell(i, i <= n)).join('')}</span>`;
export const levelTag = (n) => `<span class="level">${neck(n).replace('class="neck"', 'class="neck" aria-hidden="true"')}${LEVELS[n]}</span>`;
// The same neck as a slider: tap a fret or slide along it, songs up to that level.
// 0 is any level; tapping the chosen fret again goes back to it.
const upTo = (n) => (n ? `Up to ${LEVELS[n].toLowerCase()}` : 'Any level');
export const levelPicker = (max) => `<div class="level level-pick"><div class="neck-slider" role="slider" tabindex="0" aria-label="Level" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${max}" aria-valuetext="${upTo(max)}">${neck(max).replace('class="neck"', 'class="neck" aria-hidden="true"')}</div><span class="level-word" aria-hidden="true">${upTo(max)}</span></div>`;
function showLevel(pick, n) {
  const slider = pick.querySelector('[role=slider]');
  slider.setAttribute('aria-valuenow', n);
  slider.setAttribute('aria-valuetext', upTo(n));
  pick.querySelectorAll('.neck > i').forEach((fret, i) => fret.classList.toggle('on', i < n));
  pick.querySelector('.level-word').textContent = upTo(n);
}
// Makes a levelPicker work. changed(n) runs once per new level.
export function levelSlider(pick, changed) {
  const slider = pick.querySelector('[role=slider]');
  const neckEl = pick.querySelector('.neck');
  let value = +slider.getAttribute('aria-valuenow');
  const set = (n) => { n = Math.max(0, Math.min(5, n)); showLevel(pick, n); if (n !== value) { value = n; changed(n); } };
  const fretAt = (x) => { const r = neckEl.getBoundingClientRect(); return Math.max(1, Math.min(5, Math.floor(((x - r.left) / r.width) * 5) + 1)); };
  let start = null; // { fret, value, moved }
  slider.addEventListener('pointerdown', (e) => {
    slider.setPointerCapture?.(e.pointerId);
    start = { fret: fretAt(e.clientX), value, moved: false };
  });
  slider.addEventListener('pointermove', (e) => {
    if (!start) return;
    const fret = fretAt(e.clientX);
    if (fret !== start.fret) start.moved = true;
    if (start.moved) set(fret);
  });
  const end = (e) => {
    if (!start) return;
    const fret = fretAt(e.clientX);
    set(!start.moved && fret === start.value ? 0 : fret);
    start = null;
  };
  slider.addEventListener('pointerup', end);
  slider.addEventListener('pointercancel', () => { start = null; });
  slider.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (step) set(value + step);
    else if (e.key === 'Home') set(0);
    else if (e.key === 'End') set(5);
    else return;
    e.preventDefault();
  });
}
// rest: makes it a button, as on the song screen where it opens the settings.
export const capoTag = (n, rest = null) => (!n ? '' : rest ? tap('capo', `${drawn('capo')}Capo <span class="num">${n}</span>`, rest) : `<span class="capo">${drawn('capo')}Capo <span class="num">${n}</span></span>`);
// A shipped song he changed on this phone. Quiet text: the song screen's colour belongs to the chords.
export const versionTag = () => '<span class="version-tag">Your version</span>';

// ---------- Layout ----------

export const topBar = (title, { back = '#songs', label = 'Back to songs', after = '' } = {}) => `<header class="bar ${back ? '' : 'home'}">${back ? iconButton('back', label, { href: back }) : ''}<h1 tabindex="-1" class="${title.length > 22 ? 'long' : ''}">${esc(title)}</h1>${after}</header>`;
// title, hint and control are HTML
// The bar at the bottom of the main screens: songs, chords and tuner.
const TABS = [['songs', 'Songs'], ['chords', 'Chords'], ['tuner', 'Tuner']];
export const tabBar = (here) => `<nav class="tabs" aria-label="Main">${TABS.map(([id, text]) => `<a href="#${id}" ${id === here ? 'aria-current="page"' : ''}>${drawn(id)}${text}</a>`).join('')}</nav>`;
// A small heading that groups the rows of a settings panel.
export const settingGroup = (title, { icon = '' } = {}) => `<h3 class="set-group${icon ? ' with-icon' : ''}">${icon ? drawn(icon) : ''}${esc(title)}</h3>`;
export const settingRow = (title, hint, control, cls = '') => `<div class="set ${cls}"><div>${title}${hint ? `<p class="small">${hint}</p>` : ''}</div>${control}</div>`;
// A quiet line with links in it: each [text] in the line becomes a link, with
// the attributes of the next entry in links ({ href, target, ... } or { id } for a button).
export function quietLinks(text, links) {
  let n = 0;
  const html = esc(text).replace(/\[([^\]]+)\]/g, (_, word) => { const a = links[n++] ?? {}; return a.href ? `<a class="quiet-link" ${attrs(a)}>${word}</a>` : `<button type="button" class="quiet-link" ${attrs(a)}>${word}</button>`; });
  return `<p class="quiet-links">${html}</p>`;
}
export const notice = ([title, text]) => `<div class="notice" role="alert"><h2>${title}</h2><p>${text}</p></div>`;
// A short note in the dock, with one action. Gone on the next tap elsewhere.
export const flash = (text, actionHtml = '') => `<div class="flash" role="status"><p>${esc(text)}</p>${actionHtml}</div>`;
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
  // heading: HTML for the title, when it is more than words.
  // closed: runs once when this sheet goes, however it goes.
  open(title, html, { heading = esc(title), closed = null } = {}) {
    const was = dialog.open;
    if (onClosed && onClosed !== closed) { const before = onClosed; onClosed = null; before(); }
    onClosed = closed;
    const top = was ? dialog.scrollTop : 0;
    dialog.innerHTML = `<div class="panel"><header><h2 id="sheet-title" tabindex="-1">${heading}</h2>${button('Done', { style: 'quiet', 'data-close': true })}</header>${html}</div>`;
    if (!was) { dialog.showModal(); $('#sheet-title', dialog).focus(); }
    dialog.scrollTop = top;
    return $('.panel', dialog);
  },
  close() { if (dialog.open) dialog.close(); },
};
let onClosed = null;
dialog.addEventListener('close', () => { const run = onClosed; onClosed = null; run?.(); });
dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) sheet.close(); });

// An album cover, or an empty square of the same size while there is none.
// drop: a picture that does not load takes its place with it (no empty slot).
export const coverArt = (c, cls = '', { drop = false } = {}) => (c ? `<img class="cover ${cls}" src="${esc(c.art)}" alt="" loading="lazy" decoding="async" onerror="${drop ? 'this.parentElement.hidden=true' : 'this.style.visibility=\'hidden\''}">` : `<span class="cover none ${cls}" aria-hidden="true"></span>`);

// ---------- Chords ----------

// A chord as a coloured tile. The root is large and the rest small, so every
// tile has the same size and every root sits in the same place.
// kind: '' (above words), 'mid', 'big', 'strum down' or 'strum up'
export function chordTile(name, kind = '', rest = null) {
  const k = M.chordLook(name);
  const cls = ['tile', k.pc === null ? '' : `root-${k.pc}`, k.shade, kind, k.root.length > 2 ? 'root3' : k.root.length === 2 ? 'root2' : '', k.extra.length > 4 ? 'extra5' : ''].filter(Boolean).join(' ');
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
// A pair of chords to practise: the two tiles, where it comes from, the best so far.
export const pairRow = ({ a, b, song, best }, i) => tap('pair-row', `<span class="pair-tiles">${chordTile(a, 'mid')}${chordTile(b, 'mid')}</span><span class="pair-text"><span>${esc(song)}</span>${best === undefined ? '' : `<span class="small">Best <span class="num">${best}</span></span>`}</span>${drawn('next')}`, { 'data-pair': i, 'aria-label': `Practise ${a} and ${b}, from ${song}${best === undefined ? '' : `, best ${best}`}` });
// One of the trainer's two chords: the big tile over its shape.
export const trainerCard = (name, inst) => `<div class="trainer-card">${chordTile(name, 'big')}${chordDiagram(name, inst)}</div>`;

// The shapes on top of a song, each a button, and Choose at the right edge:
// the cards slide under it. How many are learned is only said, not shown.
// known: name => whether he has learned it.
export const chordStrip = (names, inst, known) => {
  const hidden = names.filter(known).length;
  return `<div class="reel">${names.map((n) => `<button type="button" data-shape="${esc(n)}" class="${known(n) ? 'known' : ''}" aria-label="${esc(n)} shape">${chordCard(n, inst)}</button>`).join('')}</div><button type="button" id="choose" aria-label="Choose chords on top${hidden ? `, ${hidden} learned` : ''}">${drawn('chords')}<span>Choose</span></button>`;
};

// ---------- Timing ----------

const beatsPerBar = (time) => { const [n, d] = String(time ?? '4/4').split('/').map(Number); return n && d ? (n * 4) / d : 4; };

// One bar of beat dots: filled while a chord sounds, a hollow ring for silence.
export const beatDots = (beats) => `<span class="beat-dots" aria-hidden="true">${beats.map((on) => `<i class="${on ? 'on' : ''}"></i>`).join('')}</span>`;
// A line of a chart without words, as bars: two to a row, every beat a column.
// A chord tile starts at its beat and spans its beats; a chord that runs into
// the next row starts that row again. events: [{ event, i }] with beats.
export function barGrid(events, time) {
  const perBar = beatsPerBar(time);
  const total = events.reduce((sum, { event }) => sum + event.beats, 0);
  const bars = Math.max(1, Math.ceil(total / perBar - 1e-9));
  const across = perBar * 2;
  const rows = [];
  for (let r = 0; r * 2 < bars; r++) {
    const from = r * across;
    const barsHere = Math.min(2, bars - r * 2);
    const to = from + barsHere * perBar;
    let at = 0;
    const tiles = [];
    const sounding = Array(barsHere * perBar).fill(false);
    for (const { event, i } of events) {
      const start = at;
      const end = at + event.beats;
      at = end;
      const a = Math.max(start, from);
      const b = Math.min(end, to);
      if (b <= a) continue;
      // Beats can be halves: a tile covers the columns it starts in up to where it ends.
      const c0 = Math.floor(a - from + 1e-9);
      const c1 = Math.max(c0 + 1, Math.ceil(b - from - 1e-9));
      for (let k = c0; k < c1; k++) sounding[k] = true;
      // Tied over a bar line: the name sits in the middle of the larger part.
      const n = c1 - c0;
      const line = Math.floor(c0 / perBar + 1) * perBar;
      const left = line - c0;
      const shift = line < c1 ? (left >= n - left ? `padding-right:${(((n - left) / n) * 100).toFixed(1)}%` : `padding-left:${((left / n) * 100).toFixed(1)}%`) : null;
      tiles.push(`<span class="bar-chord${n === 1 ? ' one' : ''}" style="grid-column:${c0 + 1} / ${c1 + 1}">${chordTile(event.name, '', { 'data-i': i, style: shift, ...(start < from ? { tabindex: '-1' } : {}) })}</span>`);
    }
    const barEls = Array.from({ length: barsHere }, (_, k) => `<span class="bar${k === barsHere - 1 ? ' end' : ''}" style="grid-column:${k * perBar + 1} / span ${perBar}">${beatDots(sounding.slice(k * perBar, (k + 1) * perBar))}</span>`).join('');
    rows.push(`<div class="bar-grid" style="--beats:${perBar}">${barEls}${tiles.join('')}</div>`);
  }
  return rows.join('');
}
// A chart tile whose name does not fit on one line, even with the small part at
// its smallest, stacks it: the root on top, the small part under it. Never cut.
export function fitTiles(root) {
  for (const t of root.querySelectorAll('.bar-chord .tile')) {
    t.classList.remove('stack', 'tight');
    const b = t.querySelector('b');
    const small = t.querySelector('small');
    if (small && b.getBoundingClientRect().width + small.getBoundingClientRect().width > t.clientWidth) t.classList.add('stack');
    // A two-letter root (C#) wider than the tile on its own: as the long roots, a size smaller.
    if (b.getBoundingClientRect().width > t.clientWidth) t.classList.add('tight');
  }
}
// A rest in a chart: one bar of hollow dots, then how long it is.
export const restRow = (bars, time, rest = {}, perBar = beatsPerBar(time)) => tap('rest-row', `<span class="bar-grid" style="--beats:${perBar}"><span class="bar end">${beatDots(Array(perBar).fill(false))}</span></span><span class="small">Rest, <span class="num">${bars}</span> bar${bars === 1 ? '' : 's'}</span>`, rest);
// One chord in Chords on top: pressed while it stays on top.
// On top: ticked in its corner.
export const chooseCard = (name, inst, onTop) => `<button type="button" data-chord="${esc(name)}" aria-pressed="${onTop}">${onTop ? drawn('tick') : ''}${chordCard(name, inst)}</button>`;

// The song screen's dock: Auto-scroll and Follow me, or while playing Now and Next.
// before: a notice or note above it, as HTML.
// Playing: Now and Next above, and the button he tapped is Stop, in the same
// spot and size; the other start button keeps its room but is not there.
// started: 'auto' or 'follow'.
const startRow = (started = null, asking = false) => {
  const off = started ? { 'aria-hidden': 'true', tabindex: '-1', disabled: true } : {};
  const stop = button('Stop', { style: 'main', id: 'stop' });
  const auto = button('Auto-scroll', { id: 'auto', icon: 'auto', ...off });
  const follow = button(asking ? 'Waiting for microphone' : 'Follow me', { style: 'main', id: 'follow', icon: 'follow', disabled: asking, ...off });
  // Stop lies over the button he tapped, which keeps its room: same spot, same size.
  return `<div class="dock-row${started ? ` playing-${started}` : ''}"><span class="spot-auto">${auto}${started === 'auto' ? stop : ''}</span><span class="spot-follow">${follow}${started === 'follow' ? stop : ''}</span></div>`;
};
export const songDock = ({ playing, started = null, asking = false, before = '' }) => (playing
  ? `<button type="button" class="hint" id="hint" hidden></button>${waveDock()}<div class="dock-body play"><div class="now-next"><div class="now"><span id="now-label">Now</span><div id="now"></div></div><button type="button" class="next" id="next"><span id="next-label">Next</span><span class="next-pair"><span id="next-tile"></span><span id="next-shape"></span></span></button></div>${startRow(started)}</div>`
  : `${before}${waveDock()}<div class="dock-body">${startRow(null, asking)}</div>`);
// The count-in in the Now slot: the beat number on the Now tile's shape.
export const countTile = (n) => `<i class="tile count" aria-label="Count in ${n}">${n}</i>`;

// The top while playing: what part this is, and the pace when the app sets it.
// mode: 'auto' or 'follow'. pass: the loop pass, or 0 when not looping. speed: percent.
export const stageBar = ({ section, mode, pass = 0, speed = 100, click = false }) => `<div class="stage">
    <div class="stage-text">${mode === 'follow' ? '<span class="ear" id="ear"></span>' : pass ? drawn('loop') : ''}<div class="stage-words"><span class="section" id="section">${esc(section)}</span><span class="small" id="pass" aria-live="polite">${pass ? `Pass <span class="num">${pass}</span>, <span class="num">${speed}%</span>` : ''}</span></div></div>
    ${iconButton('metronome', 'Click the beat', { id: 'click-toggle', 'aria-pressed': String(!!click) })}
    ${mode === 'auto' ? stepper('speed', speed, 30, 200, 'Speed', `${speed}%`, { small: true, id: 'speed' }) : ''}
  </div>`;

// A section name in a song: a button that looks exactly like the heading did.
export const sectionHeading = (text, i) => `<h2><button type="button" class="section-name" data-section="${i}">${esc(text)}</button></h2>`;

// A shared song before it is saved: cover, title, level, words or not, and its chords.
export const sharedCard = ({ cover, title, artist, level, words, chords }) => `<section class="shared">
      <div class="shared-head">${cover ? coverArt(cover) : ''}<div><h2>${esc(title ?? 'Song')}</h2>${artist ? `<p class="small">${esc(artist)}</p>` : ''}</div></div>
      <div class="shared-meta">${levelTag(level)}<span class="small">${words ? 'With words' : 'Chords only'}</span></div>
      <div class="shared-chords">${chords.slice(0, 6).map((n) => chordTile(n)).join('')}${chords.length > 6 ? `<span class="small"><span class="num">+${chords.length - 6}</span> more</span>` : ''}</div>
    </section>`;

// The tuner's field: every string at its real thickness, evenly spaced, the
// names in pegs along the bottom. Idle, the drawn tuner (or his drawing) sits over them.
export const tunerField = () => `<div class="string-field" id="field">${illustration('tuner') || `<span class="tuner-idle">${drawn('tuner')}</span>`}<svg class="string-lines" aria-hidden="true"></svg><div class="pegs" id="pegs"></div></div>`;
// The strings, drawn for a field w x h. strings: [{ name, width }]. gap: px between strings.
// current: the string he plays; bend: px it bends sideways, with the note in a dot there;
// tuned: that string is in tune; off: cents to show under the dot.
export function tunerStrings({ w, h, strings, gap, current = -1, bend = null, tuned = false, off = null, around = null }) {
  const x0 = w / 2 - ((strings.length - 1) * gap) / 2;
  const bottom = h - 64;
  const mid = Math.round(bottom * 0.42);
  return strings.map((s, i) => {
    const x = x0 + i * gap;
    const cls = i !== current ? 'rest' : tuned ? 'tuned' : 'current';
    // Idle, strings stop 8 clear of the drawn tuner, with round ends.
    if (around && Math.abs(x - around.x) < around.r + s.width / 2) {
      return `<path class="${cls} broken" d="M${x} 0V${around.y - around.r - s.width / 2}M${x} ${around.y + around.r + s.width / 2}V${bottom}" stroke-width="${s.width}"/>`;
    }
    if (i !== current || bend === null) return `<path class="${cls}" d="M${x} 0V${bottom}" stroke-width="${s.width}"/>`;
    // The note in a dot where the string is: ink while it is out, the tuned colour once in tune.
    const b = tuned ? 0 : bend;
    const dx = x + b;
    const pull = x + b / 0.75;
    const line = tuned ? `M${x} 0V${bottom}` : `M${x} 0C${pull} ${mid * 0.55} ${pull} ${mid * 1.45} ${x} ${bottom}`;
    const cents = off === null || tuned ? '' : `<text class="cents" x="${dx + (b < 0 ? 32 : -32)}" y="${mid + 6}" text-anchor="${b < 0 ? 'start' : 'end'}">${off > 0 ? '+' : off < 0 ? '\u2212' : ''}${Math.abs(off)}</text>`;
    return `<path class="${cls}" d="${line}" stroke-width="${s.width}"/><circle class="note-dot${tuned ? ' tuned' : ''}" cx="${dx}" cy="${mid}" r="22"/><text class="note-name" x="${dx}" y="${mid + 7}">${esc(s.name)}</text>${cents}`;
  }).join('');
}
// A string's name in a peg under it: tap to listen to that one only.
export const tunerPeg = (s, i, { x, label, current, locked, tuned }) => `<button type="button" class="peg${current ? ' current' : ''}${tuned ? ' tuned' : ''}" data-string="${i}" aria-pressed="${locked}" aria-label="${esc(label)}" style="left:${x}px">${tuned ? drawn('tick') : ''}<span>${esc(s.name)}</span></button>`;
