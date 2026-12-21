# Picky

Guitar and ukulele songbook for one player, used on his phone. Plain HTML, CSS and ES modules, no build step. GitHub Pages serves the `main` branch root.

## Adding a song

1. Create `songs/<title-in-kebab-case>.cho` in the format below.
2. Run `node tools/build-index.mjs`. It checks the song and rebuilds `songs/index.json`.
3. Run `node --test`, commit both files, push to `main`. The app picks it up the next time it opens online.

```
{title: Song title}
{artist: Artist}
{apple: https://music.apple.com/us/song/123}   the recording on Apple Music, opened by tapping the cover
{lyrics: https://www.musixmatch.com/lyrics/...}  optional page with the words; without it the song links to a web search for its lyrics
{cover: https://is1-ssl.mzstatic.com/.../600x600bb.jpg}  its album art on Apple's server, never a file in the repo
{instrument: guitar}     guitar, ukulele or both
{key: A}                 sounding key, so after the capo
{capo: 2}                leave out when there is none
{level: 3}               optional 1 to 5; leave it out, Picky works it out (see Difficulty)
{tempo: 92}              quarter notes per minute, sets the auto-scroll pace
{time: 4/4}              4/4, 3/4 or 6/8
{strum: D - D U D - D U} one bar in eighth notes: down, up or - for nothing
{pick: B 3 2 1 2 3 2 1}  one bar of picking: B bass note, 1 thinnest string, 1+2 together, - nothing
{view: pick}             opens in chords, strum or pick

{section: Verse 1}
[G]Words with the [C]chord before the syllable
[G:4] [C:2] [D:2]        G for four beats, C and D for two
{comment: A short hint}
{rest: 16}               beats without guitar
```

- Give every chord its beats. Each line must add up to whole bars, the tests check this.

- Chords are the shapes he plays. With capo 2, a G shape sounds like A.
- Write every repeat out. Never "Chorus x2": follow mode needs the real order.
- Follow mode hears one chord per `[ ]`. When a chord lasts several lines, repeat it at the start of each line so the page keeps moving.
- To mix picking and strumming, put `{view: pick}` or `{view: strum}` under a section heading, with its own `{pick: ...}` or `{strum: ...}` if needed. It holds until the next one. The song then opens in Mixed. A pasted version with words gets the same per-section styles.
- Pick the default view from how the song is really played: picked riffs `pick`, strummed parts `strum`.
- A song that changes time signature gets `{meter: ...}`, which skips the whole bars check.
- Check chords against more than one source and say when versions disagree.

### Difficulty

`difficulty` in `js/music.js` adds points for four things: the hardest shape (a real barre 2, or 3 when it is over a quarter of the song; several awkward shapes 1), the number of chords (4 to 5: 1, 6 to 8: 2, 9 or more: 3), chord changes per second at the song's tempo (0.6: 1, 1.2: 2) and technique (picking, power chord riffs, changing bars: 1 each). Power chords (D5, A5...) together count as one chord. 0 to 1 is Very easy, 2 to 3 Easy, 4 to 5 Medium, 6 to 7 Hard, 8 or more Very hard. A song with a real barre is never below Medium. Only set `{level:}` when the song is clearly harder or easier than this says, and give the reason on a `#` line under it (the parser skips `#` lines).

### Words

This repository and its site are public. Put lyrics in a file only when the song is in the public domain or the owner wrote it. For other songs add a chord chart: section names and chords per line, no words. He can paste a sheet with words on his phone; that copy stays on the phone. Lyrics without chords get the chart's chords placed by timing (`fitWords` in `js/chordpro.js`). He can send a song to friends with Share in the song settings.

## Code

No build step and no framework. Every piece of interface has one home, and screens only put pieces together.

| Change | File |
|---|---|
| Interface colours, fonts, corners | `css/tokens.css` |
| Chord colours | `css/chords.css` |
| A button, tile, diagram, panel | `js/ui/components.js` with `css/components.css` |
| Layout of one screen | `js/screens/<screen>.js` with `css/screens.css` |
| How a song is drawn | `js/ui/sheet-music.js` |
| Illustrations and waves | `js/ui/art.js`, files in `art/` |
| Follow me and Auto-scroll | `js/player.js` (no interface), `js/follow.js` (which chord is next) |
| Microphone, pitch, chroma | `js/audio.js` |
| Guitar or ukulele by one strum (the tuner's first step) | `js/instrument-ear.js` |
| Chords, keys, shapes, difficulty | `js/music.js` (`chordShapes` lists every way to play a chord; his choices are in `store.shapes`) |
| Tapping a chord: ways to play it, learned | `js/ui/chord-panel.js` |
| Album covers (iTunes search on the phone, never in the repo) | `js/covers.js` |
| Song files and pasted sheets | `js/chordpro.js` |
| Saved data, song collection | `js/store.js`, `js/songs.js` |
| Moving between screens (never set `location.hash` directly) | `js/nav.js` `go()` |

- Use an existing component before writing HTML in a screen. If two screens need it, it belongs in `components.js`.
- No colours outside `tokens.css` and `chords.css`, apart from fixed ink on fixed light or yellow.
- Icons are the drawn ones in `components.js` (`drawn(name)`), never a new inline SVG or a text symbol. Give a button its icon with `button(text, { icon })`; guitar and ukulele always carry theirs through `GUITAR_UKULELE`. Pick one of the two with `instrumentSwitch`; only the library uses `instrumentPicks`, where both can be on (greyed out when off, outlined in the instrument's colour when on).
- Difficulty is always the neck from `levelTag`; the library filter `levelPicker` is the same neck with tappable frets.
- `sw.js` is the offline copy: add new files to its list.
- The song screen stays calm. Colour there belongs to the chords.

### Adding an illustration

He draws these himself. Two transparent PNG files of the same size go in `art/`: `<name>-lines.png` and `<name>-colour.png`. Switch the name on in `js/ui/art.js`, add both files to `sw.js`. The lines are drawn in the ink colour, so they turn light in dark mode.

No em dashes in copy, docs or comments.

Never mention Claude or AI in the app, the song files or the site.
