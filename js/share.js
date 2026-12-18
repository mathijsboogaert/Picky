// Sends one song to a friend as a link. The song travels packed inside the
// part after #, so it never reaches a server. Opening the link shows the
// get screen, which saves it under the same id. Phones that cannot pack it,
// and songs too long for a link, go as text to paste under Add song.
const HOW = 'To add it to Picky: copy this whole message, open Picky, tap +, then paste.';
const VERSION = 1;
const MAX = 6000; // longest link we send, in characters

export const canLink = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

const toBase64url = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64url = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const here = () => (typeof location === 'undefined' ? 'https://picky.local/' : location.origin + location.pathname);

// A song the friend's Picky already ships brings its own cover and Apple link.
export const withoutCover = (source) => source.replace(/^\{(cover|apple):[^}\n]*\}[ \t]*\r?\n?/gm, '');

export async function makeLink(id, source, site = here()) {
  const packed = await through(new TextEncoder().encode(JSON.stringify({ id, source })), new CompressionStream('deflate-raw'));
  return `${site}#get/${VERSION}.${toBase64url(packed)}`;
}

// The packed part of a Picky link anywhere in a text, or null.
export const findLink = (text) => /#get\/([0-9]+\.[A-Za-z0-9_-]+)/.exec(text ?? '')?.[1] ?? null;

// { id, source }, or { error: 'broken' | 'newer' | 'unsupported' }.
export async function readLink(hash) {
  const data = String(hash ?? '').replace(/^.*#?get\//, '');
  const m = /^([0-9]+)\.([A-Za-z0-9_-]+)$/.exec(data.trim());
  if (!m) return { error: 'broken' };
  if (+m[1] > VERSION) return { error: 'newer' };
  if (+m[1] < 1) return { error: 'broken' };
  if (!canLink()) return { error: 'unsupported' };
  try {
    const d = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await through(fromBase64url(m[2]), new DecompressionStream('deflate-raw'))));
    if (typeof d?.id !== 'string' || !/^[a-z0-9-]+$/.test(d.id) || typeof d.source !== 'string' || !d.source.trim()) return { error: 'broken' };
    return { id: d.id, source: d.source };
  } catch { return { error: 'broken' }; }
}

// Returns what happened, in words for the screen.
// shipped: Picky ships this id, so the friend has the cover already.
export async function shareSong({ id, source, title, shipped }) {
  const text = `${title} for Picky. Tap the link to add it.`;
  let url = canLink() ? await makeLink(id, shipped ? withoutCover(source) : source).catch(() => null) : null;
  const long = !!url && url.length > MAX;
  if (long) url = null;
  if (url) {
    try {
      if (navigator.share) { await navigator.share({ title, text, url }); return 'Shared.'; }
    } catch (err) { if (err.name === 'AbortError') return 'Not shared.'; }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); return 'Link copied. Paste it in a message.'; } catch { return 'Sharing is not available here.'; }
  }
  // As text: they paste the whole message under Add song.
  const whole = `${HOW}\n\n${source.trim()}\n`;
  const sent = long ? 'Too long for a link, so it went as text. They paste it under Add song.' : null;
  try {
    if (navigator.share) { await navigator.share({ title: `${title} for Picky`, text: whole }); return sent ?? 'Shared.'; }
  } catch (err) { if (err.name === 'AbortError') return 'Not shared.'; }
  try { await navigator.clipboard.writeText(whole); return sent ?? 'Copied. Paste it in a message to a friend.'; } catch { return 'Sharing is not available here.'; }
}

export const isShared = (text) => text.includes(HOW);
export const unwrap = (text) => text.replace(HOW, '').trim();

// A note for the song screen to show once it opens: 'saved' after new words,
// 'replaced' with the old source for Undo. Held in memory only.
let waiting = null;
export const noteFor = (id, kind, old = null) => { waiting = { id, kind, old }; };
export function takeNote(id) {
  const n = waiting?.id === id ? waiting : null;
  waiting = null;
  return n;
}
