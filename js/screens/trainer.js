// The change trainer sheet: two chords, one minute, the changes counted.
import { $, onTap, say } from '../ui/dom.js';
import { store, setBest } from '../store.js';
import { Trainer } from '../trainer.js';
import { Click } from '../audio.js';
import { button, sheet, stepper, notice, micHelp, drawn, trainerCard } from '../ui/components.js';

// pair: { a, b, key } from hardestPair; tempo and perBar time the count-in.
// done: runs when the sheet goes, so the screen under it can show a new best.
export function changeTrainer({ pair, inst, capo = 0, tempo = 90, perBar = 4, done = () => {} }) {
  const { a, b, key } = pair;
  const click = new Click();
  let result = null; // the count he saves, at the end
  const bestLine = () => (store.best[inst][key] === undefined ? '' : `Best <span class="num">${store.best[inst][key]}</span>`);
  const trainer = new Trainer({ a, b, capo, beat: 60 / tempo, perBar, countIn: store.practice.countIn, onState: show, onBeat: ({ accent }) => click.tick(accent) });

  const panel = sheet.open('Change trainer', `<div class="trainer">
    <div class="trainer-pair">${trainerCard(a, inst)}${trainerCard(b, inst)}</div>
    <p class="trainer-line">Switch ${a} and ${b} as often as you can in one minute.</p>
    <div class="trainer-clock" aria-live="polite"><b id="clock" class="num">60</b><p id="changes">Changes <span class="num">0</span></p><p class="small" id="best">${bestLine()}</p></div>
    <div id="trainer-msg"></div>
    <div id="trainer-end"></div>
    ${button('Start', { style: 'main', icon: 'trainer', id: 'train' })}
  </div>`, { closed: () => { trainer.stop(); click.close(); done(); } });

  function show() {
    const { phase, left, changes, counting, blocked } = trainer;
    const go = $('#train', panel);
    const line = $('#changes', panel);
    $('#clock', panel).textContent = phase === 'count' ? counting : phase === 'done' ? 0 : left;
    $('#clock', panel).classList.toggle('counting', phase === 'count');
    // The slot under the clock: Count in, then the changes; he counts himself when the mic is blocked.
    line.hidden = phase === 'done';
    line.classList.toggle('small', !!blocked && phase === 'run');
    line.innerHTML = phase === 'count' ? 'Count in' : blocked && phase === 'run' ? 'Count them yourself' : `Changes <span class="num">${changes}</span>`;
    $('#best', panel).hidden = phase !== 'idle';
    $('#trainer-msg', panel).innerHTML = blocked && phase !== 'idle' ? notice(micHelp(blocked)) : '';
    go.disabled = phase === 'asking';
    if (phase === 'done') {
      if (result === null) { result = blocked ? 0 : changes; drawEnd(); }
      go.dataset.save = 'yes';
      go.innerHTML = 'Save';
      return;
    }
    delete go.dataset.save;
    go.innerHTML = phase === 'asking' ? 'Waiting for microphone' : trainer.busy ? 'Stop' : `${drawn('trainer')}Start`;
    if (phase !== 'done') { result = null; $('#trainer-end', panel).innerHTML = ''; }
  }
  // The end: the sentence follows the stepper, and a new best says so before he saves.
  function drawEnd() {
    const old = store.best[inst][key];
    const better = result > 0 && (old === undefined || result > old);
    $('#trainer-end', panel).innerHTML = `<div class="trainer-end"><p class="trainer-said">Time. <span class="num">${result}</span> change${result === 1 ? '' : 's'}.</p>${stepper('count', result, 0, 999, 'Changes')}${better ? `<p class="trainer-said">${drawn('tick')}New best</p>` : ''}</div>`;
    say(`Time. ${result} changes.`);
  }

  onTap(panel, {
    '#train': (go) => {
      if (go.dataset.save) {
        setBest(inst, key, result);
        $('#best', panel).innerHTML = bestLine();
        result = null;
        trainer.stop(); // back to the start, the new best under the clock
        return;
      }
      if (trainer.busy) { trainer.stop(); return; }
      if (store.practice.countIn) click.wake(); // in the tap, for iPhone
      trainer.start();
    },
    '[data-step=count]': (btn) => { result = Math.max(0, Math.min(999, result + +btn.dataset.d)); drawEnd(); $(`[data-step=count][data-d="${btn.dataset.d}"]`, panel)?.focus(); },
  });
  show();
}
