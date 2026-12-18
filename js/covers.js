// Album covers, found with Apple's iTunes search on the phone itself. Nothing
// goes in the public repository. A cover links to the song on Apple Music.
const KEY = 'picky-covers';
let covers = {};
try { covers = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { covers = {}; }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(covers)); } catch { /* full: covers are only nice to have */ } };

// { art, url, album } for a song, or null while unknown, hidden or not found.
export function coverOf(id) {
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
  if (covers[id] || !meta?.title || !navigator.onLine) return Promise.resolve(coverOf(id));
  if (!waiting.has(id)) {
    waiting.set(id, search(`${meta.title} ${meta.artist ?? ''}`).then((data) => {
      waiting.delete(id);
      if (!data) return null; // no answer: try again next time
      const title = plain(meta.title);
      const artist = plain(meta.artist);
      const list = (data.results ?? [])
        .filter((r) => r.artworkUrl100 && r.trackViewUrl)
        .sort((a, b) => score(b) - score(a))
        .map((r) => ({ art: r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/300x300bb.'), url: r.trackViewUrl, album: r.collectionName ?? '' }));
      function score(r) { return (plain(r.artistName).includes(artist) || artist.includes(plain(r.artistName)) ? 2 : 0) + (plain(r.trackName).startsWith(title) ? 1 : 0); }
      covers[id] = { list: list.filter((c, i) => list.findIndex((d) => d.art === c.art) === i).slice(0, 5), n: 0 };
      keep();
      return coverOf(id);
    }));
  }
  return waiting.get(id);
}

export function nextCover(id) { if (covers[id]) { covers[id].n++; keep(); } }
export function hideCover(id, off) { covers[id] = { ...(covers[id] ?? { list: [], n: 0 }), off }; keep(); }
