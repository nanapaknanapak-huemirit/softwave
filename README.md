# Softwave

A local, private music sketch studio. Type a mood, press **Generate**, and Softwave composes a short track with chords, bass, arpeggio, melody and drums — then plays it in the browser and exports WAV or MIDI. Switch to **Lyrics melody** to write your own lyrics in a structured songwriter, turn them into a syllable-aligned original guide, and optionally sing the vowels with a local formant voice: soft female, male or choir.

The **Song Garden** front-end turns that engine into a playful four-step flow: pick a vibe, write your words, shape the melody note by note, then play and share. Melody nudges stay in the chosen scale, follow the lyrics into playback, WAV/MIDI and share links, and reset automatically when the words change.

**Live site:** https://nanapaknanapak-huemirit.github.io/softwave/

Softwave is **not** a neural clone of a hosted music service. It is a seeded algorithmic composer plus a small Web Audio synth kit. That keeps it instant, free, reproducible and completely on-device.

## Song Garden

- **Step 1 · Vibe** — eighteen presets as emoji cards, plus a short prompt and a one-tap surprise reroll.
- **Step 2 · Words** — voice chips, the structured songwriter, live syllable counts and rhyme hints; picking a voice or typing lyrics switches to Lyrics melody automatically.
- **Step 3 · Melody** — the syllable melody shown as a colourful note grid. Tap a note, then **Higher** or **Lower** to move it by scale steps; **New melody** rerolls and **Reset** returns to the generated version.
- **Step 4 · Play** — play, balance with the mixer, and export WAV/MIDI. Key, scale, tempo, length, seed and the share link live under **More magic**.
- **More magic** keeps the pro controls close without crowding the play flow. Melody edits are stored as compact `mel` share parameters and regenerate cleanly when lyrics, seed or preset change.


## Status

`beta` — scaffold, composition engine, Web Audio playback, arrangement timeline, mixer, persistence, sharing, the lyric songwriter, the lyrics melody guide, formant vocal guides and WAV/MIDI export are implemented. Unit tests, the static check and the production build pass. Browser audio and visual rendering still need a human pass; see `05-review/review.md`.

## Preset palette

Eighteen presets are grouped into three categories:

- **Subgenres / Micro-genres** — Lo-fi, Chill, Synthwave, City Pop, Downtempo, Trip-hop, Vaporwave.
- **Atmospheres / Mood aesthetics** — Ambient, Cinematic, Uplifting, Dreamy, Melancholic, Suspense.
- **Functional music** — Focus, Sleep, Meditation, Workout, Gaming.

## Lyrics, guide melody and formant vocals

Lyrics mode composes an original guide melody and can optionally sing its vowels with a lightweight formant synthesizer:

- One note per syllable, with word-initial syllables and strong beats favouring chord tones.
- Two bars per line, falling back to one bar per line when the arrangement is crowded.
- A separate RNG fork derived from the lyrics, so different words produce different melodies and the same inputs stay reproducible.
- An eight-character melody fingerprint for provenance.
- Voice presets: **No vocals**, **Soft female**, **Male voice** and **Choir** (3–5 voices), with vibrato, breath and choir-size controls.
- The vocal controls stay visible in both modes. Choosing a voice while instrumental switches to Lyrics melody and focuses the lyric editor, so the singer is reachable on first load.
- When a voice sings lyrics, the melody guide is muted automatically so the vocal leads; unmute **Melody** in the mixer to hear both, and the guide is restored when the voice is set to **No vocals** or the mode returns to Instrumental.
- A dedicated **Vocals** lane in the timeline and mixer, plus a conditional sixth MIDI track on channel 4 (`Voice Oohs`).

This is not neural singing or voice cloning. `voice.js` maps the vowels of each syllable to formant frequencies, so the result is a wordless-but-vowel-shaped vocal guide. Diction is approximate: consonants and phoneme timing are not modelled, and Dutch/English spellings are approximated heuristically. The vocals lane is hidden in instrumental mode.

Originality is structural: no melody corpus, no lookup, no sampling and no network call. This guarantees algorithmic generation, not legal clearance against coincidental similarity; the user remains responsible for final clearance.

## Songwriter

Lyrics mode includes a small songwriter for composing your own original words on-device:

- Sections (Intro, Verse, Chorus, Bridge, Outro) that you can add, reorder, retype and remove.
- One input per line with a live syllable count and a rhyme key.
- Rhyme hints from a small, hand-written English word bank; click a chip to swap the last word.
- Named drafts saved in `localStorage` under `softwave:lyrics-drafts:v1`, plus a **Raw text** toggle for pasting plain lyrics.
- The songwriter serialises to the same plain-text format the melody guide already reads, so share links and exports keep working.

No text is generated for you, no corpus is sampled and nothing leaves the page. Rhyme hints are suggestions, not a pronunciation dictionary.

## Quick start

Requires Node.js 22 (no npm packages are installed).

```bash
node scripts/serve.mjs
# open http://127.0.0.1:8080/
```

Or with npm scripts:

```bash
npm test        # node --test tests/*.test.mjs
npm run check   # static integrity checks
npm run build   # copy deployable files to _site/
npm run icons   # regenerate PNG icons and the OG image
```

The app is plain ES modules and static files. Opening `index.html` directly also works in most browsers, but serving it is recommended so the service worker can register.

## How it works

1. **Prompt + preset + controls** become a seed and a set of arrangement options.
2. **`composer.js`** plans sections (intro / A / B / A′ / outro), chooses chord progressions, writes a motif-based melody, bass pattern, arpeggio and 16-step drums.
3. **`lyrics.js`** parses lyric lines and syllables, attaches vowel tokens and builds a quantized rhythm for the guide melody.
4. **`voice.js`** maps vowels to formant tables, normalizes voice settings and plans choirs.
5. **`theory.js`** supplies scales, chord spelling, voice leading and pitch helpers.
6. **`instruments.js` + `effects.js`** render the parts with subtractive synths, formant vocals, noise drums, reverb, delay and a compressor.
7. **`engine.js`** schedules events with a 25 ms lookahead transport; **`render.js`** replays the same graph in an `OfflineAudioContext` for export.
8. **`export.js`** writes a 16-bit stereo WAV or a Type-1 MIDI file.

The same seed, prompt, preset, lyrics and variation always produce the same notes. The share link stores those values in the URL fragment; nothing is sent to a server.

## Controls

| Action | Control |
| --- | --- |
| Step navigation | Vibe / Words / Melody / Play stepper, or the next/back buttons |
| Generate | button, `G` |
| Reroll variation | button, `R` |
| Shape melody | tap a note, then Higher / Lower / New melody / Reset |
| Play / pause | play button, `Space` |
| Stop | stop button |
| Loop | loop button, `L` |
| Seek | timeline slider, `←` / `→` (hold `Shift` for 4 beats) |
| Export | WAV / MIDI buttons, `W` / `M` |
| Composition mode | Instrumental / Lyrics melody toggle |
| Vocal guide | Voice preset, vibrato, breath and choir size (always visible; a voice switches to Lyrics melody) |
| Shortcuts | header button or footer link |

Keyboard shortcuts pause while you are typing in the prompt, lyrics, seed or a slider.

## Project layout

```
softwave/
├── index.html                 app shell
├── manifest.webmanifest       installable PWA metadata
├── sw.js                      offline shell cache
├── assets/
│   ├── css/theme.css          tokens, base controls, modal, toasts
│   ├── css/studio.css         layout and studio components
│   ├── css/song-garden.css    candy theme, stepper, melody grid, confetti
│   ├── favicon.svg
│   ├── icons/                 generated PNG icons + OG image
│   └── js/                    app, state, ui, composer, lyrics, voice, songwriter, rhymes, synth, engine, export
├── scripts/                   serve, check, build, icon generation
├── tests/                     Node test runner suites
├── 01-concept/                brief and scope
├── 02-music-design/           harmony, rhythm and instrument decisions
├── 03-arrangement/            section and lane plan
├── 04-documentation/          production report
├── 05-review/                 review notes and open items
└── versions/                  version notes
```

## Privacy

- No accounts, uploads, analytics, API keys or third-party scripts.
- Tracks, lyric melodies and formant vocals are generated deterministically in the page.
- Settings, mix, the last prompt and lyrics live in `localStorage` under `softwave:v1`.
- Named lyric drafts live in `localStorage` under `softwave:lyrics-drafts:v1`.
- The service worker caches the app shell locally.
- The static check rejects runtime network APIs in `assets/js`.

## Verification

```bash
npm test
npm run check
npm run build
```

`npm run check` validates JS syntax, local references, duplicate ids, module imports, manifest icons, the service-worker shell, required docs and package scripts, and rejects runtime network APIs. The WAV/MIDI encoders, composer, lyrics parser, voice/formant helpers, songwriter model, rhyme bank and preset palette are covered by unit tests.

## License

MIT — see `LICENSE`.
