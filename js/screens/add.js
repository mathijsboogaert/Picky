// Add a song by pasting a chord sheet, or edit one.
import { $, $$, app, esc, onTap, clamp } from '../ui/dom.js';
import { store, save, backup, restore } from '../store.js';
import { findSong, load, matchShipped } from '../songs.js';
import { importSheet, parseSong, chordNames, toChordPro, copyTiming, stripHead, fitWords, keepChartChords, carryStyles } from '../chordpro.js';
import { isShared, unwrap, findLink, noteFor } from '../share.js';
import { button, field, select, segmented, pressOne, topBar, GUITAR_UKULELE } from '../ui/components.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function addScreen(id) {
  const old = id ? load(findSong(id)) : null;
  const m = old?.meta ?? {};
  let inst = m.instrument ?? (Array.isArray(store.lib.plays) && store.lib.plays.length === 1 ? store.lib.plays[0] : 'guitar');
  let capoChosen = !!old;
  let whose = 'picky';
  let fitted = null;
  // A shipped chart has no words yet: start empty so pasted words are not mixed into the chart.
  const chartOnly = !!old && !old.mine && !old.song.lines.some((l) => l.type === 'line' && !l.bare);

  app.innerHTML = `${topBar(old ? 'Edit song' : 'Add song', old ? { back: `#song/${id}`, label: 'Back to the song' } : {})}
  <main class="scroll"><form class="form" novalidate>
    ${old && !old.mine ? '<p>Paste just the words, or a sheet with chords. Picky puts its own chords and timing on them. It stays on this phone.</p>' : ''}
    ${button(old ? 'Paste words' : 'Paste sheet or link', { id: 'paste', icon: 'songs' })}
    <label>${old ? 'Words, with or without chords' : 'Chords and words'}<textarea class="field" id="text" spellcheck="false" autocapitalize="off" autocomplete="off">${esc(old && !chartOnly ? stripHead(old.source) : '')}</textarea></label>
    <p class="small" id="found" role="status"></p>
    ${old ? `<div id="whose" hidden><p class="small">Whose chords?</p>${segmented('whose', [['picky', 'Keep Picky\'s chords'], ['sheet', 'Use the pasted ones']], 'picky', 'Whose chords')}</div>` : ''}
    ${field('Title', 'title', m.title)}${field('Artist', 'artist', m.artist)}
    ${old ? '' : '<p class="small" id="same" role="status"></p>'}
    ${segmented('inst', [...GUITAR_UKULELE, ['both', 'Both']], inst, 'Instrument')}
    <div class="pair">${field('Beats per minute', 'tempo', m.tempo, { inputmode: 'numeric', placeholder: 90 })}<label>Capo${select(Array.from({ length: 10 }, (_, i) => [i, i || 'None']), +m.capo || 0, { id: 'capo', cls: 'field' })}</label></div>
    <p class="err" id="err" role="alert"></p>
    <button class="btn main">Save song</button>
    ${old ? '' : `<section class="backup"><h2>Backup</h2><p class="small">Pasted songs, favourites and learned chords live on this phone only. ${plural(store.mine.length, 'pasted song')}.</p><div>${button('Save a backup', { id: 'export' })}<label class="btn plain">Restore<input type="file" id="import" class="sr" accept=".json,application/json"></label></div><p class="small" id="backup-msg" role="status"></p></section>`}
  </form></main>`;
  const form = $('.form');
  const text = $('#text');

  // Reads the box, says what it found, and fills in what it can.
  // A song Picky ships: a pasted copy saves as his version of it, not as a second song.
  let shippedId = null;
  function sameAsShipped() {
    if (old) return;
    shippedId = matchShipped($('#title').value, $('#artist').value);
    $('#same').textContent = !shippedId ? '' : store.mine.some((s) => s.id === shippedId) ? 'Saving replaces your version of this song.' : 'Picky has this song. Saving makes it your version.';
  }

  function check() {
    // A Picky link opens the shared song.
    const link = findLink(text.value);
    if (link) {
      $('#found').textContent = 'A shared song. Opening it.';
      location.hash = `#get/${link}`;
      return { meta: {}, body: '', names: [], link: true };
    }
    if (isShared(text.value)) text.value = unwrap(text.value);
    const { meta, body } = importSheet(text.value);
    const names = [...new Set(chordNames(parseSong(body)))];
    $('#found').textContent = names.length ? `Found ${plural(names.length, 'chord')}: ${names.slice(0, 9).join(' ')}${names.length > 9 ? ' and more' : ''}`
      : !text.value.trim() ? (old ? 'Paste the words. Chords are optional.' : 'Chords above the words, or in [G] brackets.')
      : old ? 'Just words. Picky puts its chords on them when you tap Save song.' : 'No chords found yet.';
    if (meta.capo && !capoChosen) $('#capo').value = clamp(+meta.capo || 0, 0, 9);
    for (const k of ['title', 'artist', 'tempo']) if (meta[k] && !$(`#${k}`).value) $(`#${k}`).value = meta[k];
    if (old) {
      fitted = names.length ? keepChartChords(body, old.song) : null;
      $('#whose').hidden = !names.length;
      if (names.length) $('#found').textContent = fitted ? `${fitted.matched} of your ${fitted.total} chords match Picky's version. Its chords and timing go where your sheet puts them.` : 'This sheet is too different from Picky\'s version, so its own chords will be used.';
    }
    if (['guitar', 'ukulele', 'both'].includes(meta.instrument) && !old) { inst = meta.instrument; pressOne($(`[data-inst="${inst}"]`), $$('[data-inst]', form)); }
    sameAsShipped();
    return { meta, body, names };
  }
  check();

  function keep(source, title) {
    const slug = title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'song';
    const songId = id ?? shippedId ?? `my-${slug}-${Date.now().toString(36)}`;
    const before = store.mine;
    store.mine = [...store.mine.filter((s) => s.id !== songId), { id: songId, source }];
    if (save()) return songId;
    store.mine = before;
    return null;
  }

  text.addEventListener('input', check);
  for (const k of ['title', 'artist']) $(`#${k}`).addEventListener('input', sameAsShipped);
  $('#capo').addEventListener('change', () => { capoChosen = true; });
  onTap(form, {
    '[data-whose]': (b) => { whose = b.dataset.whose; pressOne(b, $$('[data-whose]', form)); },
    '[data-inst]': (b) => { inst = b.dataset.inst; pressOne(b, $$('[data-inst]', form)); },
    '#paste': async () => {
      try {
        const pasted = await navigator.clipboard.readText();
        if (!pasted.trim()) throw new Error('Nothing to paste');
        text.value = pasted;
        check();
      } catch { text.focus(); $('#found').textContent = 'Press and hold in the box to paste.'; }
    },
    '#export': async () => {
      const file = new File([backup()], 'picky-backup.json', { type: 'application/json' });
      try {
        if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      } catch (err) { if (err.name === 'AbortError') return; }
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 5000);
    },
  });
  $('#import')?.addEventListener('change', async (e) => {
    try { $('#backup-msg').textContent = `Restored ${plural(restore(await e.target.files[0].text()), 'song')}.`; } catch (err) {
      $('#backup-msg').textContent = err.message === 'Phone full' ? 'Phone full. Nothing restored.' : 'That is not a Picky backup.';
    }
    e.target.value = '';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const { meta, body, names, link } = check();
    if (link) return;
    const title = $('#title').value.trim();
    const fail = (message, focus) => { $('#err').textContent = message; focus?.focus(); };
    if (!names.length && old && text.value.trim()) {
      text.value = fitWords(text.value, old.song);
      check();
      $('#err').textContent = '';
      $('#found').textContent = 'Picky placed the chords on your words. Check them, move any that sit wrong, then tap Save song.';
      text.focus({ preventScroll: true });
      text.setSelectionRange(0, 0);
      text.scrollTop = 0;
      text.scrollIntoView({ block: 'center' });
      return;
    }
    if (!names.length) { fail(text.value.trim() ? 'Just words, and this song is not in Picky yet, so there are no chords to put on them. Paste a sheet with chords.' : 'Paste a chord sheet first.', text); return; }
    if (!title) { fail('Add a title.', $('#title')); return; }
    const saved = keep(toChordPro({
      title, artist: $('#artist').value.trim(), instrument: inst, capo: whose === 'picky' && fitted ? m.capo : +$('#capo').value || '', tempo: $('#tempo').value.trim(),
      key: whose === 'picky' && fitted ? m.key : meta.key ?? m.key, time: meta.time ?? m.time, strum: meta.strum ?? m.strum, pick: meta.pick ?? (old ? m.pick : undefined), view: meta.view ?? (old ? m.view : undefined), level: m.level,
      body: !old ? body : carryStyles(whose === 'picky' && fitted ? fitted.body : copyTiming(body, old.song), old.song),
    }), title);
    if (!saved) { fail('Phone full. Song not saved.'); return; }
    navigator.storage?.persist?.().catch(() => {});
    if (old) noteFor(saved, 'saved');
    location.replace(`#song/${saved}`);
  });
}
