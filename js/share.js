// Sends one song to a friend as text. They paste it under Add song, which
// reads it back with its timing and strumming. Nothing goes on the website.
const HOW = 'To add it to Picky: copy this whole message, open Picky, tap +, then paste.';

// Returns what happened, in words for the screen.
export async function shareSong(source, title) {
  const text = `${HOW}\n\n${source.trim()}\n`;
  try {
    if (navigator.share) { await navigator.share({ title: `${title} for Picky`, text }); return 'Shared.'; }
  } catch (err) { if (err.name === 'AbortError') return 'Not shared.'; }
  try { await navigator.clipboard.writeText(text); return 'Copied. Paste it in a message to a friend.'; } catch { return 'Sharing is not available here.'; }
}

export const isShared = (text) => text.includes(HOW);
export const unwrap = (text) => text.replace(HOW, '').trim();
