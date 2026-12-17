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

const wave = (n, d) => `<path fill="var(--wave-${n})" d="${d}"/>`;
export const waveHeader = () => illustration('header') || `<svg class="wave-header" viewBox="0 0 390 150" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${[
  wave(2, 'M-10 118C50 92 90 146 160 136C240 124 205 44 290 50C340 54 350 8 400 -8L400 13.1C353.8 28.2 343.8 69.4 296.7 66.3C218.7 61.8 252 129.3 162.4 141.8C92.4 151.8 50 101.6 -10 126.2Z'),
  wave(1, 'M-10 124.8C50 100 92 150.8 162 140.8C250 128.4 216.4 58.8 295.6 63.6C343.2 66.8 353.2 24.8 400 9.6L400 32.5C357.4 46.6 347.4 83.4 302.9 81.3C231.2 78 263 134.1 164.6 147C94.6 157 50 110.4 -10 133.6Z'),
  wave(3, 'M-10 132.3C50 108.8 94.2 156.1 164.2 146.1C261 133.2 228.9 75.1 301.8 78.6C346.7 80.9 356.7 43.3 400 29L400 44.8C359.6 58.4 349.6 92.4 306.8 90.8C239.2 88.4 270 137.2 166 150.4C96 160.4 50 116 -10 138.4Z'),
  wave(1, 'M-10 137C50 114.4 95.6 159.4 165.6 149.4C268 136.3 236.9 85.4 305.7 88.1C349 89.8 359 55 400 41.3L400 65.9C363.4 78.6 353.4 107.8 313.5 107.1C252.9 106.2 282 142.5 168.4 156.2C98.4 166.2 50 125.6 -10 146.6Z'),
  wave(4, 'M-10 145.2C50 124 98 165.2 168 155.2C280 141.6 250.6 103.2 312.4 104.4C352.8 105.2 362.8 75.2 400 62.4L400 80C366 92 356 118 318 118C262 118 290 146 170 160C100 170 50 132 -10 152Z'),
].join('')}</svg>`;
// Only the ribbon. The dock under it is plain CSS, so it can have any height.
export const waveDock = () => `<svg class="wave-dock" viewBox="0 0 390 58" preserveAspectRatio="none" aria-hidden="true">${[
  wave(2, 'M-10 24C60 -4 110 0 170 16C230 32 290 34 400 2V60H-10Z'),
  wave(1, 'M-10 30C60 6.2 110 7.8 170 23.2C233 39.3 296 40 400 11V60H-10Z'),
  wave(3, 'M-10 34.4C60 13.7 110 13.5 170 28.5C235.2 44.6 300.4 44.4 400 17.6V60H-10Z'),
  wave(4, 'M-10 38.4C60 20.5 110 18.7 170 33.3C237.2 49.5 304.4 48.4 400 23.6V60H-10Z'),
].join('')}<path fill="var(--board)" d="M-10 44C60 30 110 26 170 40C240 56.3 310 54 400 32V60H-10Z"/></svg>`;
