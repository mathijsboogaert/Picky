// The settings panel of one song.
import { $, onTap } from '../ui/dom.js';
import { store, save, prefs } from '../store.js';
import { isShipped, soundsLike, findSong } from '../songs.js';
import { shareSong } from '../share.js';
import { transposeChord, easiestCapo } from '../music.js';
import { button, toggle, select, segmented, stepper, settingRow, sheet, plainArrow, countLabel, GUITAR_UKULELE } from '../ui/components.js';

const PATTERNS = {
  '4/4': [['D - D - D - D -', 'All down'], ['D - D U D - D U', 'Down, down up'], ['D - D U - U D U', 'Campfire'], ['D U D U D U D U', 'Down up, non stop']],
  '3/4': [['D - D - D -', 'All down'], ['D - D U D U', 'Waltz'], ['D U D U D U', 'Down up, non stop']],
  '6/8': [['D - - D - -', 'Two downs'], ['D - - D - U', 'Rolling'], ['D - D D - D', 'Gallop'], ['D U D U D U', 'Down up, non stop']],
};
const NEXT_SLOT = { D: 'U', U: '-', '-': 'D' };
const SLOT_NAME = { D: 'down', U: 'up', '-': 'rest' };

// view() gives the song as it is now, redraw() applies a change.
export function songSettings({ id, view, pattern, redraw }) {
  const p = prefs(id);

  function strumming(v) {
    const slots = pattern();
    const now = slots.join(' ');
    const known = PATTERNS[v.meta.time ?? '4/4'] ?? [];
    const options = known.some(([x]) => x === now) ? known : [[now, 'Own pattern'], ...known];
    const slot = (s, i) => `<button type="button" data-slot="${i}" aria-label="Strum ${i + 1}: ${SLOT_NAME[s]}">${plainArrow(s)}<small>${countLabel(i, v.meta.time)}</small></button>`;
    return settingRow('Show strumming', 'Arrows show each strum, down or up', toggle(p.strums ? 'On' : 'Off', p.strums, { id: 'show-strums' }))
      + settingRow('Strumming pattern', 'Tap a strum: down, up or rest', `<div class="slots">${slots.map(slot).join('')}</div>${select(options, now, { id: 'pattern', 'aria-label': 'Pattern' })}`, 'tall');
  }

  function open() {
    const v = view();
    const best = easiestCapo(v.names.map((n) => transposeChord(n, v.capo)), v.inst);
    const changed = v.steps || v.capo !== v.baseCapo;
    const panel = sheet.open('Song settings', [
      settingRow('Play it on', '', segmented('inst', GUITAR_UKULELE, v.inst, 'Instrument')),
      strumming(v),
      v.inst === 'guitar' || v.baseCapo ? settingRow('Capo', v.capo ? soundsLike(v) : 'No capo', stepper('capo', v.capo, 0, 9, 'Capo')) : '',
      settingRow('Change key', changed ? '<button type="button" class="link" id="original">Back to original</button>' : 'Original key', stepper('steps', v.steps, -11, 11, 'Key', v.steps > 0 ? `+${v.steps}` : v.steps)),
      v.inst === 'guitar' ? settingRow('Make it easier', best === v.capo ? 'Already the easiest' : `${best ? `Capo ${best}` : 'No capo'}, same key, simpler shapes`, button('Do it', { id: 'easier', disabled: best === v.capo })) : '',
      settingRow('Text size', '', stepper('size', store.size, 14, 34, 'Text size')),
      settingRow('Words', 'Paste a version with lyrics, or change this one', button('Edit', { href: `#words/${id}` })),
      settingRow('Share with a friend', '<span id="share-note">Sends the song with your words, strumming and timing</span>', button('Share', { id: 'share' })),
      v.mine ? settingRow(isShipped(id) ? 'Your version' : 'This song', '', button('Delete', { style: 'danger', id: 'delete' })) : '',
    ].join(''));

    const apply = (change, focus) => { change(); save(); redraw(); open(); if (focus) $(focus)?.focus(); };
    onTap(panel, {
      '[data-inst]': (b) => apply(() => { p.inst = b.dataset.inst; }),
      '#show-strums': () => apply(() => { p.strums = !p.strums; }, '#show-strums'),
      '[data-slot]': (b) => apply(() => { const s = pattern(); s[b.dataset.slot] = NEXT_SLOT[s[b.dataset.slot]]; p.strum = s.join(' '); p.strums = true; }, `[data-slot="${b.dataset.slot}"]`),
      '[data-step]': (b) => apply(() => {
        const d = +b.dataset.d;
        if (b.dataset.step === 'size') store.size += d;
        else p[b.dataset.step] = v[b.dataset.step] + d;
      }, `[data-step="${b.dataset.step}"][data-d="${b.dataset.d}"]`),
      '#share': async () => { $('#share-note').textContent = await shareSong(findSong(id).source, v.meta.title); },
      '#original': () => apply(() => { delete p.steps; delete p.capo; }),
      '#easier': () => apply(() => { p.steps = v.steps + v.capo - best; p.capo = best; }),
      '#delete': (b) => {
        if (!b.dataset.sure) { b.dataset.sure = 'yes'; b.textContent = 'Delete from this phone?'; return; }
        store.mine = store.mine.filter((s) => s.id !== id);
        save();
        location.hash = '#songs';
      },
    });
    $('#pattern').addEventListener('change', (e) => apply(() => { p.strum = e.target.value; p.strums = true; }, '#pattern'));
  }
  open();
}
