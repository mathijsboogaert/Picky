// The panel for one chord: every way to play it, and whether he has learned it.
// Used by the song screen and My chords.
import { onTap } from './dom.js';
import { store, setKnown, setShape } from '../store.js';
import * as M from '../music.js';
import { button, iconButton, sheet, chordDiagram, chordTile } from './components.js';

export function chordPanel(name, inst, changed = () => {}) {
  const ways = M.chordShapes(name, inst);
  let at = Math.max(0, ways.findIndex((s) => M.shapeId(s) === M.shapeId(M.chordShape(name, inst))));
  function draw() {
    const known = store.known[inst].includes(name);
    const easier = name === 'F' && inst === 'guitar' && at === 0 ? '<p class="small">Too hard for now? Swipe to a shape without the full barre.</p>' : '';
    const panel = sheet.open(name, `<div class="big-shape">
      <div class="ways">${iconButton('back', 'Previous way to play it', { id: 'prev', disabled: ways.length < 2 })}${chordDiagram(name, inst, ways[at])}${iconButton('next', 'Next way to play it', { id: 'next', disabled: ways.length < 2 })}</div>
      <p class="small" role="status">${at === 0 ? 'The usual way' : 'Your way'}, <span class="num">${at + 1}</span> of <span class="num">${ways.length}</span></p>${easier}
      ${button(known ? 'Show it on top again' : 'I know this one, hide it', { style: 'main', id: 'learned', icon: 'tick' })}
      <p class="small">Your way and Learned apply to every song.</p></div>`, { heading: chordTile(name, 'mid') });
    onTap(panel, {
      '#prev': () => turn(-1),
      '#next': () => turn(1),
      '#learned': () => { setKnown(inst, name, !known); changed(); sheet.close(); },
    });
  }
  function turn(d) {
    at = (at + d + ways.length) % ways.length;
    setShape(inst, name, at ? M.shapeId(ways[at]) : null);
    changed();
    draw();
  }
  draw();
}
