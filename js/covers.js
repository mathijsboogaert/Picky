// Album covers, found with Apple's iTunes search on the phone itself. Nothing
// goes in the public repository. A cover links to the song on Apple Music.
const KEY = 'picky-covers';
let covers = {};
try { covers = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { covers = {}; }
// False when the phone is full. Found covers are only nice to have, his own picture is not.
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(covers)); return true; } catch { return false; } };

// Covers the song files name ({apple:} and {cover:}): these come first.
let fixed = {};
export function setFixedCovers(map) { fixed = map; }

// { art, url, album } for a song, or null while unknown, hidden or not found.
// Why a song has no cover, in words for the settings.
export function coverStatus(id) {
  const c = covers[id];
  if (!c && fixed[id]) return 'From Apple Music. Tap it to listen.';
  if (!c) return navigator.onLine ? 'Looking it up' : 'Not looked up yet: you are offline';
  if (c.off) return 'Hidden';
  if (c.own) return 'Your own picture';
  if (fixed[id] && !c.n) return 'From Apple Music. Tap it to listen.';
  if (c.list?.length) return `${c.list[c.n % c.list.length].album || 'From Apple Music'}. Tap it to listen.`;
  return c.error === 'no-answer' ? 'Apple did not answer. Try again later.' : 'Apple has no match for this title and artist.';
}
export function coverOf(id) {
  if (covers[id]?.own && !covers[id].off) return { art: covers[id].own, url: '', album: '' };
  if (fixed[id] && !covers[id]?.off && !covers[id]?.n) return fixed[id];
  const c = covers[id];
  return c && !c.off && c.list?.length ? c.list[c.n % c.list.length] : null;
}
export const coverHidden = (id) => !!covers[id]?.off;
export const coverChoices = (id) => covers[id]?.list?.length ?? 0;

let calls = 0;
function search(term) {
  return new Promise((done) => {
    const name = `pickyCover${++calls}`;
    const script = document.createElement('script');
    const end = (data) => { delete window[name]; script.remove(); clearTimeout(timer); done(data); };
    const timer = setTimeout(() => end(null), 8000);
    window[name] = end;
    script.onerror = () => end(null);
    script.src = `https://itunes.apple.com/search?${new URLSearchParams({ term, media: 'music', entity: 'song', limit: '8', callback: name })}`;
    document.head.append(script);
  });
}

const plain = (t) => (t ?? '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const waiting = new Map();
// Looks the song up once; later visits use the saved answer, offline too.
export function findCover({ id, meta }) {
  if (fixed[id]) return Promise.resolve(coverOf(id));
  const c = covers[id];
  const retry = c && !c.list?.length && !c.own && !c.off && Date.now() - (c.at ?? 0) > 864e5;
  if ((c && !retry) || !meta?.title || !navigator.onLine) return Promise.resolve(coverOf(id));
  if (!waiting.has(id)) {
    waiting.set(id, search(`${meta.title} ${meta.artist ?? ''}`).then((data) => {
      waiting.delete(id);
      if (!data) { covers[id] = { list: [], n: 0, error: 'no-answer', at: Date.now() }; keep(); return null; }
      const title = plain(meta.title);
      const artist = plain(meta.artist);
      const list = (data.results ?? [])
        .filter((r) => r.artworkUrl100 && r.trackViewUrl)
        .sort((a, b) => score(b) - score(a))
        .map((r) => ({ art: r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/300x300bb.'), url: r.trackViewUrl, album: r.collectionName ?? '' }));
      function score(r) { return (plain(r.artistName).includes(artist) || artist.includes(plain(r.artistName)) ? 2 : 0) + (plain(r.trackName).startsWith(title) ? 1 : 0); }
      covers[id] = { list: list.filter((c, i) => list.findIndex((d) => d.art === c.art) === i).slice(0, 5), n: 0, error: list.length ? null : 'no-match', at: Date.now() };
      keep();
      return coverOf(id);
    }));
  }
  return waiting.get(id);
}

export function nextCover(id) { if (covers[id]) { covers[id].n++; keep(); } }
export function hideCover(id, off) { covers[id] = { ...(covers[id] ?? { list: [], n: 0 }), off }; keep(); }

// Look again now, after a failed try.
export function retryCover(entry) { delete covers[entry.id]; keep(); return findCover(entry); }

// His own picture: made small and square, kept on this phone only.
export function ownCover(id, file) {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => {
      const size = 240;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const side = Math.min(img.width, img.height);
      canvas.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      const before = covers[id];
      covers[id] = { ...(before ?? { list: [], n: 0 }), own: canvas.toDataURL('image/jpeg', 0.8), off: false };
      if (keep()) { done(); return; }
      if (before) covers[id] = before; else delete covers[id];
      fail(new Error('full'));
    };
    img.onerror = () => fail(new Error('Not a picture'));
    img.src = URL.createObjectURL(file);
  });
}
// A deleted song leaves no cover behind.
export function forgetCover(id) { if (covers[id]) { delete covers[id]; keep(); } }
export function dropOwnCover(id) { if (covers[id]) { delete covers[id].own; keep(); } }
