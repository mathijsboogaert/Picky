// Illustrations and waves.
//
// To add a drawing: put two transparent files of the same size in art/
//   art/<name>-lines.png    the linework, any single colour
//   art/<name>-colour.png   the colour underneath
// and add the name with its pixel size below. The app draws the lines in ink, so
// they turn light in dark mode. Spots without a drawing stay as they are.
// Add the files to sw.js too, so they work offline.
const DRAWINGS = {
  // header: [1170, 450],      library, next to the title
  // tuner: [1170, 900],       tuner before it starts
  // nothing: [900, 900],      no songs match
  // favourites: [900, 900],   no favourites yet
  // chords: [900, 900],       no chords learned yet
};

export function illustration(name) {
  const size = DRAWINGS[name];
  if (!size) return '';
  return `<div class="drawing drawing-${name}" style="aspect-ratio:${size[0]}/${size[1]}" aria-hidden="true"><img src="art/${name}-colour.png" alt=""><i style="-webkit-mask-image:url(art/${name}-lines.png);mask-image:url(art/${name}-lines.png)"></i></div>`;
}

// The library header and the dock are plain for now. A drawing named
// 'header' shows in the library header once it is switched on above.
export const waveHeader = () => illustration('header');
export const waveDock = () => '';
