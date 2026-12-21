// The tuner. One strum of all strings tells guitar or ukulele, then one string at a
// time. Every string is always there with its name; the one he plays bends out of
// line until it is in tune. Tapping Guitar or Ukulele skips the strum.
import { $, $$, app, onTap, stayAwake } from '../ui/dom.js';
import { store, save, setInstrument as chooseInstrument } from '../store.js';
import { Mic, rms, detectPitch } from '../audio.js';
import { InstrumentEar } from '../instrument-ear.js';
import { button, segmented, pressOne, topBar, micHelp, tabBar, instrumentSwitch, tunerField, tunerStrings, tunerPeg } from '../ui/components.js';

// MIDI note, name and drawn thickness, in the order you tune them.
const STRINGS = {
  guitar: [[40, 'E', 13], [45, 'A', 11], [50, 'D', 9], [55, 'G', 7], [59, 'B', 5.5], [64, 'E', 4.5]],
  ukulele: [[67, 'G', 6], [60, 'C', 9], [64, 'E', 7.5], [69, 'A', 6]],
};
const PLACE = { guitar: ['thickest', '5th', '4th', '3rd', '2nd', 'thinnest'], ukulele: ['top', '3rd', '2nd', 'bottom'] };
const GAP = { guitar: 52, ukulele: 72 }; // px between two strings
const IN_TUNE = 5; // cents
const HOLD = 1; // seconds in tune before a string is done
const FAR = 170; // cents: probably the wrong string
const QUIET = 2.5; // seconds before the last reading disappears
const FRAME = 66; // ms between two listens
const IDLE = ['One strum and I know', 'Guitar or ukulele? Take the capo off and start.'];
const STRUM = ['Strum all strings once', 'Leave them open, no fingers on the neck. Or tap Guitar or Ukulele.'];
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];

export function tunerScreen() {
  const T = store.tuner;
  const mic = new Mic();
  let phase = 'idle'; // idle, strum or string
  let ear = null;
  let timer = 0;
  let left = false; // the screen is gone
  let strings = [];
  let done = new Set();
  let locked = null;
  let current = 0;
  let cents = null;
  let recent = [];
  let good = 0;
  let quiet = 0;

  app.innerHTML = `${topBar('Tuner', { back: null })}<main class="tuner">
    <div class="pick-strings">${instrumentSwitch(store.inst)}<div id="low" ${store.inst === 'ukulele' ? '' : 'hidden'}>${segmented('low', [['no', 'High G'], ['yes', 'Low G']], T.low ? 'yes' : 'no', 'G string')}</div></div>
    <div class="message"><h2 id="word" role="status"></h2><p class="small" id="tip"></p></div>
    ${tunerField()}
    <div class="foot">${button('Start tuner', { style: 'main', id: 'listen' })}</div></main>${tabBar('tuner')}`;

  // ---------- Drawing ----------

  // The strings of the chosen instrument, low G or not.
  function setStrings() {
    const inst = store.inst;
    strings = STRINGS[inst].map(([midi, name, width], i) => ({ midi: inst === 'ukulele' && T.low && i === 0 ? midi - 12 : midi, name, width }));
  }

  function draw([word, tip]) {
    const inst = store.inst;
    const tuned = cents !== null && Math.abs(cents) <= IN_TUNE;
    if ($('#word').textContent !== word) $('#word').textContent = word;
    $('#tip').textContent = tip;
    $('.tuner').dataset.phase = phase;
    const field = $('#field');
    const w = field.clientWidth;
    const h = field.clientHeight;
    const svg = $('svg.string-lines', field);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const listening = phase === 'string';
    const bend = listening && cents !== null ? Math.max(-60, Math.min(60, cents * 1.2)) : null;
    // On a narrow phone the strings close up a little, so every peg fits.
    const gap = Math.min(GAP[inst], (w - 48) / (strings.length - 1));
    // Idle: the strings make room for the drawn tuner (36 from its centre, plus 8).
    const icon = $('.tuner-idle', field);
    const around = phase === 'idle' && icon ? { x: w / 2, y: Math.round(h * 0.28), r: 44 } : null;
    svg.innerHTML = tunerStrings({ around, w, h, strings, gap, current: listening ? current : -1, bend, tuned: listening && tuned && good >= HOLD, off: cents === null ? null : Math.round(cents) });
    const x0 = w / 2 - ((strings.length - 1) * gap) / 2;
    $('#pegs').innerHTML = strings.map((st, i) => tunerPeg(st, i, {
      x: x0 + i * gap,
      label: `${st.name}, ${PLACE[inst][i]} string`,
      current: listening && i === current,
      locked: i === locked,
      tuned: done.has(i),
    })).join('');
  }
  function redraw() { if (!left) draw([$('#word').textContent, $('#tip').textContent]); }
  // The field's size decides where the strings go: draw again when it changes.
  const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(redraw) : null;
  sized?.observe($('#field'));

  function askString() {
    const { name } = strings[current];
    if (done.size === strings.length) return ['All done. Go play.', 'Pluck any string to check it.'];
    const place = `the ${PLACE[store.inst][current]} string`;
    return [`Play ${name}, ${place}`, locked === null ? 'Any other string works too.' : 'Only listening to this one. Tap it again to let go.'];
  }
  function advice() {
    const off = Math.round(Math.abs(cents));
    if (off <= IN_TUNE) return [good >= HOLD ? 'In tune' : 'Nearly, hold it', good >= HOLD ? 'Now the next one.' : 'Let it ring.'];
    if (off > FAR) return [cents < 0 ? 'Far too low' : 'Far too high', 'Check which string you are turning.'];
    return cents < 0 ? ['Too low, tighten', `${off} cents to go`] : ['Too high, loosen', 'Go just below, then tighten up.'];
  }

  // ---------- Which instrument ----------

  // A new instrument or G string: the strings change, what was tuned is forgotten.
  function setInstrument(inst, low) {
    chooseInstrument(inst);
    T.low = inst === 'ukulele' && low;
    save();
    setStrings();
    done = new Set();
    locked = null;
    pressOne($(`[data-inst="${inst}"]`), $$('[data-inst]'));
    $('#low').hidden = inst !== 'ukulele';
    pressOne($(`[data-low="${T.low ? 'yes' : 'no'}"]`), $$('[data-low]'));
    choose(0);
    if (phase === 'strum') phase = 'string';
    draw(phase === 'idle' ? IDLE : askString());
  }

  // Strummed open: which instrument, and a ukulele's low G.
  function listenForStrum(buf, dt) {
    const answer = ear.push(buf, mic.sampleRate, dt);
    if (!answer) return;
    if (answer.single) { draw(['That was one string', 'Strum all of them once.']); return; }
    setInstrument(answer.instrument, answer.lowG);
    draw([answer.instrument === 'guitar' ? 'That is a guitar' : `That is a ukulele${answer.lowG ? ', low G' : ''}`, askString()[0]]);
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
    pressOne($(`[data-inst="${store.inst}"]`), $$('.pick-strings [data-inst]'));
    choose(locked ?? 0);
    $('#listen').textContent = problem ? 'Try again' : 'Start tuner';
    draw(problem ? micHelp(problem) : IDLE);
  }

  async function start() {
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
    phase = 'strum';
    ear = new InstrumentEar();
    // Not decided yet: neither instrument pressed until the strum answers.
    $$('.pick-strings [data-inst]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    choose(locked ?? 0);
    draw(STRUM);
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
    '[data-inst]': (b) => setInstrument(b.dataset.inst, T.low),
    '[data-low]': (b) => setInstrument('ukulele', b.dataset.low === 'yes'),
    '[data-string]': (b) => {
      const i = +b.dataset.string;
      locked = locked === i ? null : i;
      choose(i);
      draw(phase === 'idle' ? IDLE : askString());
    },
  });
  const hide = () => { if (document.hidden && phase !== 'idle') stop(); };
  document.addEventListener('visibilitychange', hide);
  setStrings();
  stop();
  // You always need the microphone here: start listening as the tuner opens.
  start();
  return () => { left = true; sized?.disconnect(); document.removeEventListener('visibilitychange', hide); stop(); app.replaceChildren(); };
}
