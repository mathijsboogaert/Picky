// Picky: starts the app and shows the right screen. Each screen is a function
// that draws itself and may return a function that cleans up.
import { $, app } from './ui/dom.js';
import { where, go, onMove } from './nav.js';
import { sheet } from './ui/components.js';
import { loadSongs, findSong } from './songs.js';
import { songsScreen } from './screens/songs.js';
import { songScreen } from './screens/song.js';
import { tunerScreen } from './screens/tuner.js';
import { addScreen } from './screens/add.js';
import { chordsScreen } from './screens/chords.js';
import { getScreen } from './screens/get.js';

const SCREENS = {
  songs: songsScreen,
  song: songScreen,
  tuner: tunerScreen,
  chords: chordsScreen,
  add: () => addScreen(),
  words: addScreen,
};

let leave = null;
function route() {
  leave?.();
  leave = null;
  sheet.close();
  // A shared song: the packed song is never split on '/'.
  const hash = where();
  if (hash.startsWith('#get/')) { app.className = 'on-get'; leave = getScreen(hash.slice(5)) ?? null; return; }
  const [name, id] = hash.slice(1).split('/');
  if (id !== undefined && !findSong(id)) { go('#songs', { replace: true }); return; }
  const screen = name in SCREENS ? name : 'songs';
  if (screen === 'song' && id === undefined) { go('#songs', { replace: true }); return; }
  app.className = `on-${screen}`;
  leave = SCREENS[screen](id) ?? null;
}

await loadSongs();
route();
onMove(() => { route(); $('h1', app)?.focus({ preventScroll: true }); });
if ('serviceWorker' in navigator && !location.search.includes('nosw')) navigator.serviceWorker.register('sw.js').catch(() => {});
