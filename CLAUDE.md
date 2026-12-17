# Picky

Guitar and ukulele songbook for one player, used on his phone. Plain HTML, CSS and ES modules, no build step. GitHub Pages serves the `main` branch root.

## Adding a song

1. Create `songs/<title-in-kebab-case>.cho` in the format below.
2. Run `node tools/build-index.mjs`. It checks the song and rebuilds `songs/index.json`.
3. Run `node --test`, commit both files, push to `main`. The app picks it up the next time it opens online.

```
{title: Song title}
{artist: Artist}
{instrument: guitar}     guitar, ukulele or both
{key: A}                 sounding key, so after the capo
{capo: 2}                leave out when there is none
{level: 3}               optional 1 to 5, worked out from the chords when left out
{tempo: 92}              optional, sets the auto-scroll pace

{section: Verse 1}
[G]Words with the [C]chord before the syllable
[G] [C] [D]
```

- Chords are the shapes he plays. With capo 2, a G shape sounds like A.
- Write every repeat out. Never "Chorus x2": follow mode needs the real order.
- Follow mode hears one chord per `[ ]`. When a chord lasts several lines, repeat it at the start of each line so the page keeps moving.
- Check chords against more than one source and say when versions disagree.

### Words

This repository and its site are public. Put lyrics in a file only when the song is in the public domain or the owner wrote it. For other songs add a chord chart: section names and chords per line, no words. He can paste a sheet with words on his phone; that copy stays on the phone.

## Code

- `js/music.js` chords, transposing, shapes, difficulty
- `js/chordpro.js` song file parser and paste importer
- `js/audio.js` microphone, pitch, chroma
- `js/follow.js` the follow engine, no DOM
- `js/app.js` the interface
- `tokens.css` colours and type, `styles.css` layout
- `sw.js` offline copy. Add new files to its list.

No em dashes in copy, docs or comments.
