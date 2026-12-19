// The settings panel of one song.
import { $, onTap } from '../ui/dom.js';
import { store, save, prefs, deleteSong } from '../store.js';
import { isShipped, soundsLike, findSong } from '../songs.js';
import { shareSong } from '../share.js';
import { coverOf, coverHidden, coverStatus, hideCover, retryCover, ownCover, dropOwnCover, forgetCover } from '../covers.js';
import { transposeChord, easiestCapo } from '../music.js';
import { button, select, stepper, settingRow, settingGroup, settingButton, sheet, plainArrow, countLabel, pickLabel, checkChip, setTicked } from '../ui/components.js';

const PATTERNS = {
  '4/4': [['D - D - D - D -', 'All down'], ['D - D U D - D U', 'Down, down up'], ['D - D U - U D U', 'Campfire'], ['D U D U D U D U', 'Down up, non stop']],
  '3/4': [['D - D - D -', 'All down'], ['D - D U D U', 'Waltz'], ['D U D U D U', 'Down up, non stop']],
  '6/8': [['D - - D - -', 'Two downs'], ['D - - D - U', 'Rolling'], ['D - D D - D', 'Gallop'], ['D U D U D U', 'Down up, non stop']],
};
const PICKS = {
  guitar: {
    '4/4': [['B 3 2 1 2 3 2 1', 'Up and down'], ['B 3 2 3 1 3 2 3', 'Rolling'], ['B 3 B 2 B 1 B 2', 'Thumb and fingers'], ['B 3+2+1 - 3+2+1 B 3+2+1 - 3+2+1', 'Pinch']],
    '3/4': [['B 3 2 1 2 3', 'Up and down'], ['B 3+2+1 - 3+2+1 - 3+2+1', 'Waltz']],
    '6/8': [['B 3 2 1 2 3', 'Up and down'], ['B 2 1 B 2 1', 'Two rolls']],
  },
  ukulele: {
    '4/4': [['4 3 2 1 2 3 2 1', 'Up and down'], ['3 2 1 2 3 2 1 2', 'Without the G'], ['3 1 2 1 3 1 2 1', 'Rolling'], ['3 2+1 3 2+1 3 2+1 3 2+1', 'Thumb and pinch']],
    '3/4': [['4 3 2 1 2 3', 'Up and down'], ['3 2+1 - 2+1 - 2+1', 'Waltz']],
    '6/8': [['4 3 2 1 2 3', 'Up and down'], ['3 2 1 3 2 1', 'Two rolls']],
  },
};
const NEXT_SLOT = { D: 'U', U: '-', '-': 'D' };
const SLOT_NAME = { D: 'down', U: 'up', '-': 'rest' };

// view() gives the song as it is now, redraw() applies a change.
// trainer: { pair, open } for the change trainer row, or null when the song has no pair.
export function songSettings({ id, view, pattern, picking, shown, views, redraw, trainer = null }) {
  const p = prefs(id);

  // The pattern of the chosen view, as tappable slots and a list of presets.
  function patternRows(v) {
    const kind = shown();
    if (kind === 'chords') return '';
    if (kind === 'mix') return settingRow('Pattern', 'Each part is strummed or picked the way the song is played. Choose Strum or Pick on the song to set your own.', '');
    const pick = kind === 'pick';
    const slots = pick ? picking() : pattern();
    const now = slots.join(' ');
    const known = (pick ? PICKS[v.inst] : PATTERNS)[v.meta.time ?? '4/4'] ?? [];
    const options = known.some(([x]) => x === now) ? known : [[now, 'Own pattern'], ...known];
    const label = (s) => (pick ? `<b class="pick-slot">${s === '-' ? '·' : s === 'B' ? 'Bass' : s}</b>` : plainArrow(s));
    const slot = (s, i) => `<button type="button" data-slot="${i}" aria-label="${pick ? 'Note' : 'Strum'} ${i + 1}: ${pick ? pickLabel(s) : SLOT_NAME[s]}">${label(s)}<small>${countLabel(i, v.meta.time)}</small></button>`;
    const hint = pick ? `Tap a note to change it. Bass is the lowest note of the chord, 1 is the thinnest string.` : 'Tap a strum: down, up or rest';
    return settingRow(pick ? 'Picking pattern' : 'Strumming pattern', hint, `<div class="slots">${slots.map(slot).join('')}</div>${select(options, now, { id: 'pattern', 'aria-label': 'Pattern' })}`, 'tall');
  }

  // Words: add them to a chart, or edit the version on this phone.
  function wordsRow(v) {
    const wordless = !v.song.lines.some((l) => l.type === 'line' && !l.bare);
    if (v.mine) return settingRow('Words', isShipped(id) ? 'Your version, on this phone only' : 'On this phone only', button('Edit', { href: `#words/${id}` }));
    if (wordless) return settingRow('Words', 'Paste the lyrics. Picky puts its chords on them.', button('Add words', { href: `#words/${id}` }));
    return settingRow('Words', 'Paste a version with lyrics, or change this one', button('Edit', { href: `#words/${id}` }));
  }

  function open() {
    const v = view();
    const best = easiestCapo(v.names.map((n) => transposeChord(n, v.capo)), v.inst);
    const changed = v.steps || v.capo !== v.baseCapo;
    const { countIn, click } = store.practice;
    const panel = sheet.open('Song settings', [
      settingGroup('Practice', { icon: 'metronome' }),
      settingRow(`<div class="row-chips">${checkChip('Count in', countIn, { 'data-practice': 'countIn' })}${checkChip('Click the beat', click, { 'data-practice': 'click' })}</div>`, 'The click is for Auto-scroll. Follow me needs a quiet room.</p><p class="small">Tap a section name to loop it.', '', 'tall practice'),
      trainer ? settingButton('Change trainer', `${trainer.pair.a} and ${trainer.pair.b}${store.best[v.inst][trainer.pair.key] === undefined ? '' : `. Best: <span class="num">${store.best[v.inst][trainer.pair.key]}</span>`}`, { id: 'open-trainer' }) : '',
      settingGroup('Playing'),
      v.inst === 'guitar' || v.baseCapo ? settingRow('Capo', v.capo ? soundsLike(v) : 'No capo', stepper('capo', v.capo, 0, 9, 'Capo')) : '',
      settingRow('Key', changed ? '<button type="button" class="link" id="original">Back to original</button>' : 'Original key', stepper('steps', v.steps, -11, 11, 'Key', v.steps > 0 ? `+${v.steps}` : v.steps)),
      v.inst === 'guitar' && best !== v.capo ? settingRow('Make it easier', `${best ? `Capo ${best}` : 'No capo'}, same key, simpler shapes`, button('Do it', { id: 'easier' })) : '',
      patternRows(v),
      settingGroup('Words and sharing'),
      wordsRow(v),
      settingRow('Share with your band', `<span id="share-note" role="status">${v.song.lines.some((l) => l.type === 'line' && !l.bare) ? 'Sends a link with your words and timing' : 'Sends a link to this song'}</span>`, button('Share', { id: 'share', icon: 'share' })),
      !v.mine ? '' : isShipped(id) ? settingRow('Picky\'s chart', 'Removes your words and changes from this phone', button('Go back', { style: 'danger', id: 'go-back' }))
        : settingRow('This song', 'On this phone only', button('Delete', { style: 'danger', id: 'delete' })),
      settingGroup('Look'),
      settingRow('Text size', '', stepper('size', store.size, 14, 34, 'Text size')),
      settingRow('Album cover', `<span id="cover-note">${coverStatus(id)}</span>`, `<div class="row-buttons">${coverOf(id) && !coverOf(id).url ? button('Remove', { id: 'cover-drop' }) : !coverOf(id) && !coverHidden(id) ? button('Try again', { id: 'cover-retry' }) : ''}<label class="btn plain">Own picture<input type="file" accept="image/*" id="cover-file" hidden></label>${button(coverHidden(id) ? 'Show' : 'Hide', { id: 'cover-hide' })}</div>`),
    ].join(''));

    // Capo or key for the instrument he plays this song on now; null goes back to the song's own.
    const setFor = (key, value) => {
      const rest = { ...p[key] };
      if (value === null) delete rest[v.inst]; else rest[v.inst] = value;
      if (Object.keys(rest).length) p[key] = rest; else delete p[key];
    };
    const apply = (change, focus) => { change(); save(); redraw(); open(); if (focus) $(focus)?.focus(); };
    onTap(panel, {
      '#open-trainer': () => trainer.open(),
      '[data-practice]': (b) => { const k = b.dataset.practice; store.practice[k] = !store.practice[k]; save(); setTicked(b, store.practice[k]); },
      '[data-slot]': (b) => apply(() => {
        const i = b.dataset.slot;
        if (shown() === 'pick') {
          const s = picking();
          const cycle = ['B', ...Array.from({ length: v.inst === 'ukulele' ? 4 : 6 }, (_, n) => String(n + 1)), '-'];
          s[i] = cycle[(cycle.indexOf(s[i]) + 1) % cycle.length];
          p.pick = { ...p.pick, [v.inst]: s.join(' ') };
        } else { const s = pattern(); s[i] = NEXT_SLOT[s[i]]; p.strum = s.join(' '); }
      }, `[data-slot="${b.dataset.slot}"]`),
      '[data-step]': (b) => apply(() => {
        const d = +b.dataset.d;
        if (b.dataset.step === 'size') store.size += d;
        else setFor(b.dataset.step, v[b.dataset.step] + d); // capo and key are kept per instrument
      }, `[data-step="${b.dataset.step}"][data-d="${b.dataset.d}"]`),
      '#share': async () => { $('#share-note').textContent = await shareSong({ id, source: findSong(id).source, title: v.meta.title, shipped: isShipped(id) }); },
      '#go-back': (b) => {
        if (!b.dataset.sure) { b.dataset.sure = 'yes'; b.textContent = 'Remove your version?'; return; }
        store.mine = store.mine.filter((s) => s.id !== id);
        save();
        sheet.close();
        redraw();
      },
      '#cover-drop': () => apply(() => dropOwnCover(id)),
      '#cover-retry': async () => { $('#cover-note').textContent = 'Looking it up'; await retryCover(view()); redraw(); open(); },
      '#cover-hide': () => apply(() => hideCover(id, !coverHidden(id))),
      '#original': () => apply(() => { setFor('steps', null); setFor('capo', null); }),
      '#easier': () => apply(() => { setFor('steps', v.steps + v.capo - best); setFor('capo', best); }),
      '#delete': (b) => {
        if (!b.dataset.sure) { b.dataset.sure = 'yes'; b.textContent = 'Delete it?'; return; }
        if (!deleteSong(id)) { b.textContent = 'Phone full. Not deleted.'; return; }
        forgetCover(id);
        location.hash = '#songs';
      },
    });
    $('#cover-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try { await ownCover(id, file); redraw(); open(); } catch (err) { $('#cover-note').textContent = err.message === 'full' ? 'Phone full. Picture not saved.' : 'That file is not a picture.'; }
    });
    $('#pattern')?.addEventListener('change', (e) => apply(() => { if (shown() === 'pick') p.pick = { ...p.pick, [v.inst]: e.target.value }; else p.strum = e.target.value; }, '#pattern'));
  }
  open();
}
