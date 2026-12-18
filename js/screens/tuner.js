// The tuner. One strum tells which instrument it is, then one string at a time:
// a single big string that bends out of line until it is in tune.
import { $, $$, app, onTap, stayAwake } from '../ui/dom.js';
import { store, save } from '../store.js';
import { Mic, rms, detectPitch } from '../audio.js';
import { InstrumentEar } from '../instrument-ear.js';
import { illustration } from '../ui/art.js';
import { button, segmented, pressOne, topBar, micHelp, tabBar, GUITAR_UKULELE } from '../ui/components.js';

// MIDI note, name and drawn thickness, in the order you tune them.
const STRINGS = {
  guitar: [[40, 'E', 13], [45, 'A', 11], [50, 'D', 9], [55, 'G', 7], [59, 'B', 5.5], [64, 'E', 4.5]],
  ukulele: [[67, 'G', 6], [60, 'C', 9], [64, 'E', 7.5], [69, 'A', 6]],
};
const PLACE = { guitar: ['thickest', '5th', '4th', '3rd', '2nd', 'thinnest'], ukulele: ['top', '3rd', '2nd', 'bottom'] };
const IN_TUNE = 5; // cents
const HOLD = 1; // seconds in tune before a string is done
const FAR = 170; // cents: probably the wrong string
const QUIET = 2.5; // seconds before the last reading disappears
const FRAME = 66; // ms between two listens
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

export function tunerScreen() {
  const T = store.tuner;
  const mic = new Mic();
  let phase = 'idle'; // idle, strum or string
  let timer = 0;
  let left = false; // the screen is gone
  let ear = null;
  let strings = [];
  let done = new Set();
  let locked = null;
  let current = 0;
  let cents = null;
  let recent = [];
  let good = 0;
  let quiet = 0;

  app.innerHTML = `${topBar('Tuner', { back: null })}<main class="tuner">
    <div class="pick-strings">${segmented('inst', GUITAR_UKULELE, null, 'Instrument')}<div id="low" hidden>${segmented('low', [['no', 'High G'], ['yes', 'Low G']], null, 'G string')}</div></div>
    <div class="reading"><b id="note"></b><div><p id="word" role="status"></p><p class="small" id="tip"></p></div></div>
    <div class="one-string">${illustration('tuner')}<svg viewBox="0 0 390 300" aria-hidden="true"></svg><span class="side low">Too low</span><span class="side high">Too high</span></div>
    <div class="pegs" id="pegs"></div>
    <div class="foot">${button('Start tuner', { style: 'main', id: 'listen' })}</div></main>${tabBar('tuner')}`;

  // ---------- Drawing ----------

  // Where a number of cents sits across the field: 3 units per cent.
  const across = (c) => 195 + Math.max(-160, Math.min(160, c * 3));
  const scale = () => [-50, -25, 0, 25, 50].map((c) => `<path class="tick" d="M${across(c)} 268v12"/>${c ? `<text class="tick-label" x="${across(c)}" y="296">${c > 0 ? `+${c}` : c}</text>` : ''}`).join('')
    + `<rect class="zone" x="${across(-IN_TUNE)}" y="262" width="${across(IN_TUNE) - across(-IN_TUNE)}" height="22" rx="3"/>`;

  // One string. Out of tune it bends towards the side it is off, with the note
  // in a dot at the bend. In tune the field goes green.
  function drawString() {
    if (phase === 'strum') return [-75, -45, -15, 15, 45, 75].map((x) => `<path d="M${195 + x} 0V300" stroke-width="5"/>`).join('');
    const width = strings[current]?.width ?? 9;
    const name = strings[current]?.name ?? '';
    if (phase !== 'string') return '<path d="M195 -400V700" stroke-width="9"/>';
    if (cents === null) return `<path class="target" d="M195 -400V700"/><path d="M195 -400V700" stroke-width="${width}"/>${scale()}`;
    const tuned = Math.abs(cents) <= IN_TUNE;
    const x = across(cents);
    const off = Math.round(cents);
    const dot = `<circle class="note-dot" cx="${x}" cy="130" r="44"/><text class="note-name" x="${x}" y="134">${name}</text><text class="cents" x="${x}" y="155">${off > 0 ? `+${off}` : off}</text>`;
    if (tuned) return `<rect class="in-tune" x="-400" y="-400" width="1190" height="1100"/><path class="tuned" d="M195 -400V700" stroke-width="${width + 4}"/>${scale()}<circle class="note-dot tuned-dot" cx="195" cy="130" r="44"/><path class="check" d="M176 131l13 13 24-27"/>`;
    const pull = 195 + (x - 195) / 0.75;
    const bow = `M195 -400V-100C${pull} 40 ${pull} 220 195 400V700`;
    const turn = off < 0 ? `<path class="turn" d="M${x + 62} 108a26 26 0 1 1 0 44"/><path class="turn-head" d="M${x + 62} 152l-9 -9 3 13Z"/>` : `<path class="turn" d="M${x - 62} 108a26 26 0 1 0 0 44"/><path class="turn-head" d="M${x - 62} 152l9 -9 -3 13Z"/>`;
    return `<path class="target" d="M195 -400V700"/><path class="bent" d="${bow}" stroke-width="${width}"/>${scale()}<path class="pointer" d="M${x} 262V284"/>${dot}${Math.abs(off) <= FAR ? turn : ''}`;
  }

  function draw([word, tip]) {
    const tuned = cents !== null && Math.abs(cents) <= IN_TUNE;
    if ($('#word').textContent !== word) $('#word').textContent = word;
    $('#tip').textContent = tip;
    $('#note').textContent = phase === 'string' && cents === null ? strings[current].name : '';
    $('#note').hidden = phase !== 'string' || cents !== null;
    $('.reading').classList.toggle('tuned', tuned);
    $('.tuner').dataset.phase = phase;
    $('.side.low').classList.toggle('on', cents !== null && cents < -IN_TUNE);
    $('.side.high').classList.toggle('on', cents !== null && cents > IN_TUNE);
    $('.one-string svg').innerHTML = drawString();
    $$('[data-string]').forEach((b, i) => {
      b.classList.toggle('tuned', done.has(i));
      b.classList.toggle('current', i === current);
      b.setAttribute('aria-pressed', i === locked);
    });
  }

  function askString() {
    const { name } = strings[current];
    if (done.size === strings.length) return ['All done. Go play.', 'Pluck any string to check it.'];
    const place = `the ${PLACE[T.inst][current]} string`;
    return [`Play ${name}, ${place}`, locked === null ? 'Any other string works too.' : 'Only listening to this one. Tap it again to let go.'];
  }
  function advice() {
    const off = Math.round(Math.abs(cents));
    if (off <= IN_TUNE) return [good >= HOLD ? 'In tune' : 'Nearly, hold it', good >= HOLD ? 'Now the next one.' : 'Let it ring.'];
    if (off > FAR) return [cents < 0 ? 'Far too low' : 'Far too high', 'Check which string you are turning.'];
    return cents < 0 ? ['Too low, tighten', `${off} cents to go`] : ['Too high, loosen', 'Go just below, then tighten up.'];
  }

  // ---------- Which instrument ----------

  function setInstrument(inst, low) {
    T.inst = inst;
    T.low = inst === 'ukulele' && low;
    save();
    strings = STRINGS[inst].map(([midi, name, width], i) => ({ midi: T.low && i === 0 ? midi - 12 : midi, name, width }));
    done = new Set();
    locked = null;
    phase = 'string';
    pressOne($(`[data-inst="${inst}"]`), $$('[data-inst]'));
    $('#low').hidden = inst !== 'ukulele';
    pressOne($(`[data-low="${T.low ? 'yes' : 'no'}"]`), $$('[data-low]'));
    $('#pegs').innerHTML = strings.map((s, i) => `<button type="button" data-string="${i}" aria-label="${s.name}, ${PLACE[inst][i]} string">${s.name}</button>`).join('');
    choose(0);
    draw(askString());
  }

  function listenForStrum(buf, dt) {
    const answer = ear.push(buf, mic.sampleRate, dt);
    if (!answer) return;
    if (answer.single) draw(['That was one string', 'Strum all of them once.']);
    else {
      setInstrument(answer.instrument, answer.lowG);
      draw([answer.instrument === 'guitar' ? 'That is a guitar' : `That is a ukulele${answer.lowG ? ', low G' : ''}`, askString()[0]]);
    }
  }

  // ---------- One string ----------

  function choose(i) {
    current = i;
    cents = null;
    recent = [];
    good = 0;
  }

  function listenToString(buf, dt) {
    const pitch = rms(buf.subarray(4096)) > 0.0015 ? detectPitch(buf, mic.sampleRate, { min: 55, max: 700 }) : null;
    if (!pitch || pitch.clarity < 0.85) {
      quiet += dt;
      if (quiet > QUIET && cents !== null) {
        const next = strings.findIndex((_, i) => !done.has(i));
        choose(locked ?? (done.has(current) && next >= 0 ? next : current));
        draw(askString());
      }
      return;
    }
    quiet = 0;
    const midi = 69 + 12 * Math.log2(pitch.freq / 440);
    const distance = (i) => Math.abs(strings[i].midi - midi);
    const heard = locked ?? strings.reduce((best, _, i) => (distance(i) < distance(best) ? i : best), 0);
    if (heard !== current) choose(heard);
    recent = [...recent, (midi - strings[current].midi) * 100].slice(-5);
    if (recent.length < 3) return;
    cents = median(recent);
    good = Math.abs(cents) <= IN_TUNE ? good + dt : 0;
    if (good >= HOLD) done.add(current);
    if (Math.abs(cents) > 12) done.delete(current);
    draw(advice());
  }

  // ---------- Microphone ----------

  function stop(problem) {
    clearInterval(timer);
    mic.onended = null;
    mic.stop();
    stayAwake(false);
    if (left) return;
    phase = 'idle';
    choose(0);
    $$('[data-inst]').forEach((b) => b.setAttribute('aria-pressed', false));
    $('#low').hidden = true;
    $('#pegs').innerHTML = '';
    $('#listen').textContent = problem ? 'Try again' : 'Start tuner';
    draw(problem ? micHelp(problem) : ['One strum and I know', 'Guitar or ukulele? Take the capo off and start.']);
  }

  async function start(inst) {
    const opening = mic.start(); // before any await, for iPhone
    const b = $('#listen');
    b.textContent = 'Waiting for microphone';
    b.disabled = true;
    let problem = null;
    try { await opening; } catch (err) { problem = err.code ?? 'failed'; }
    if (left) { mic.stop(); return; }
    b.disabled = false;
    if (problem) { stop(problem); return; }
    mic.onended = () => stop();
    stayAwake(true);
    b.textContent = 'Stop tuner';
    if (inst) setInstrument(inst, T.low);
    else {
      phase = 'strum';
      ear = new InstrumentEar();
      draw(['Strum all strings once', 'Leave them open, no fingers on the neck.']);
    }
    let last = performance.now();
    timer = setInterval(() => {
      const t = performance.now();
      const buf = mic.read(8192);
      (phase === 'strum' ? listenForStrum : listenToString)(buf, (t - last) / 1000);
      last = t;
    }, FRAME);
  }

  onTap($('.tuner'), {
    '#listen': () => (phase === 'idle' ? start() : stop()),
    '[data-inst]': (b) => (phase === 'idle' ? start(b.dataset.inst) : setInstrument(b.dataset.inst, false)),
    '[data-low]': (b) => setInstrument('ukulele', b.dataset.low === 'yes'),
    '[data-string]': (b) => {
      const i = +b.dataset.string;
      locked = locked === i ? null : i;
      choose(i);
      draw(askString());
    },
  });
  const hide = () => { if (document.hidden && phase !== 'idle') stop(); };
  document.addEventListener('visibilitychange', hide);
  stop();
  return () => { left = true; document.removeEventListener('visibilitychange', hide); stop(); app.replaceChildren(); };
}
