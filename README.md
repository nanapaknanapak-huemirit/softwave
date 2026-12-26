# Softwave

A local, private music sketch studio. Type a mood, press **Generate**, and Softwave composes a short track with pads, full chords, bass, arpeggio, melody and drums — then plays it in the browser and exports WAV, MP3 or MIDI. **Smart Chord** is on by default: it writes a rhythmic full-chord layer and keeps strong melody beats and manual edits inside the current harmony. Switch to **Lyrics melody** and write the whole song in one plain-text box; Softwave turns it into a syllable-aligned original guide, and **Match words to melody** locks a shaped tune so later word edits fit the same notes. You can optionally sing it with a local CHiAKi voice bank rendered from DiffSinger: **Text blend** for a quiet chord-aware layer under the music, or soft female, male and choir as lead voices, with sampled consonants at the **Diction** level and an automatic diatonic harmony lane. If the bank cannot load, the built-in formant synth takes over.

The **Song Garden** front-end turns that engine into a playful five-step flow: describe a vibe, write your words, shape the melody note by note, flip through the lines for audio and text, then play and share. Describe several moods and Softwave builds a weighted **genre blend**; write Suno-style `[section]` tags and the tags become the arrangement, complete with optional per-section styles and tempo. Melody nudges stay in the chosen scale and follow the lyrics into playback, WAV/MP3/MIDI and share links. Unlocked melodies reset when the words change; **Match words to melody** locks the tune so new words are fitted to it instead. The older **Medley** links still play as an ordered multi-genre song.

**Live site:** https://nanapaknanapak-huemirit.github.io/softwave/

Softwave is **not** a hosted music model. Its composer is a seeded algorithmic generator plus a small Web Audio synth kit; its singing voice is a compact pre-rendered local sample bank, not a runtime AI model or voice clone. Everything stays on-device and reproducible. An optional **Write with AI** action can draft lyrics through an OpenAI-compatible endpoint you configure; without a key or local server, a deterministic local lyric writer takes over.

## AI lyrics (optional)

**Write lyrics with AI** (Step 1, below the compose block) and **Write with AI** (Step 2, above the song text) both draft a complete `[section]`-tagged song from the current vibe prompt, style names and tempo.

- **Settings** live in the collapsible **AI lyric writer · optional cloud model** panel under the Step 2 lyrics box: Base URL (default `https://api.openai.com/v1`), Model (default `gpt-4o-mini`) and API key. Any OpenAI-compatible `/chat/completions` server works (OpenAI, OpenRouter, Groq, a local Ollama or LM Studio server, a proxy). Local and custom endpoints can run without a key; the default OpenAI host needs one.
- **What is sent**: a `POST` to `<Base URL>/chat/completions` containing the selected model, a system instruction, your vibe prompt, the current style names and the tempo. Nothing else — no lyrics history, mix, seed or audio — is sent, and only to the endpoint you typed.
- **Where the key lives**: in this browser's `localStorage` under `softwave:v1`. It is not written to share links, exports, toasts, logs or the service-worker cache, and it is sent only in the `Authorization` header to that endpoint.
- **After writing**: Step 1 puts the lyrics into the compose box and waits for **Compose full song**, so you can review or edit first. Step 2 puts them into the song-text box and refreshes the melody, exactly like typing them.
- **Sanitizing**: replies are cleaned of markdown fences, titles, chatter, unsupported tags and stage directions, then capped at 4000 characters; empty or invalid replies fall back to the local writer.
- **Local fallback** (`lyricist.js`): seeded from the prompt, styles, tempo and seed, it writes an original Intro · Verse · Pre-Chorus · Chorus · Verse · Chorus · Bridge · Chorus · Outro song from theme word banks chosen by the prompt, with repeated choruses the melody cache can share. It needs no network and runs whenever no AI endpoint is configured, when a request fails, or when the browser has no network requester; a toast reports the reason.
- **The music stays local**: chords, bass, arpeggio, drums, vocals, harmony, playback and exports never leave the page.

## Song Garden

- **Step 1 · Vibe** — a free-text field is the main control: it detects every matching genre and shows weighted blend chips you can remove. The thirty-five single-genre cards stay available under **Quick vibes**, next to a one-tap surprise reroll. **Compose full song** takes pasted words (or a whole song text), auto-structures them into a 64–96-bar Suno-like song (Intro · Verse · Pre-Chorus · Chorus · Verse · Pre-Chorus · Chorus · Bridge · Final Chorus · Outro by default), repeats whole stanzas instead of cycling lines, uses tags as hints or instrumental breaks, and immediately sings it with the chosen **Sing with** voice (Soft female, Male voice or Choir). Repeated chorus lines share one cached melody and rhythm, and chorus vocals are doubled with a delayed, lightly detuned second voice.
- **Step 2 · Song text** — one plain-text box for the whole song. Bracket tags such as `[Verse]`, `[Chorus: pop, synthwave]` or `[Bridge | cinematic, half-time @90]` set the section structure, local styles and tempo; plain lines become lyric lines and blank lines still separate stanzas. Tags with no words make an instrumental section. A live structure strip shows the sections, bar counts and tempo badges. Typing words switches to Lyrics melody and quietly blends the text under the music, while a manual voice or **No vocals** choice takes over. The **Smart Chord** toggle sits beside the mode switch.
- **Step 3 · Melody** — the syllable melody shown as a colourful note grid. Tap a note, then **Higher** or **Lower** to move it by scale steps; **Match words to melody** locks the tune, **New melody** rerolls and **Reset** returns to the generated version.
- **Step 4 · Flip It** — one card per lyric line. Flip a card to reveal its syllables, tap a syllable or line to seek, or **Hear line** to preview the line with the current voice. **Hear synth** auditions a short three-note phrase; **Reference sample** plays a labeled Edge TTS comparison clip, separate from the song voice. **Say words** reads the line with your device voice so you can check the text itself (spoken, never part of the song or exports). The card footer calls out lines that do not fit the arrangement.
- **Step 5 · Play** — play, balance with the mixer, and export WAV, MP3 or MIDI. The **🎤 Sing my words** shortcut turns the typed lyrics into the sung vocal without leaving the player. Key, scale, tempo, length, seed and the share link live under **More magic**.
- **More magic** keeps the pro controls close without crowding the play flow. Melody edits and locks are stored in share links (`mel` and `fit`); changing the vibe, key, scale, medley or length unlocks the melody so it cannot drift out of context. Length becomes **Auto** whenever tags define the structure.


## Status

`beta` — scaffold, composition engine, Smart Chord harmony, Web Audio playback, arrangement timeline, mixer, persistence, sharing, the whole-song text editor, the lyrics melody guide, the Flip It line-card explorer with voice auditions and separate Edge TTS comparison clips, local CHiAKi neural-bank vocals with formant fallback and a diatonic Harmony lane (including Text blend) and WAV/MP3/MIDI export are implemented. Unit tests, the static check and the production build pass. Browser audio and visual rendering still need a human pass; see `05-review/review.md`.

## Preset palette

Thirty-five presets are grouped into four categories:

- **Subgenres / Micro-genres** — Lo-fi, Chill, Synthwave, City Pop, Downtempo, Trip-hop, Vaporwave, Pop, Viral Pop, Cinematic Lo-Fi, EDM Ambient, Synth Layers.
- **Atmospheres / Mood aesthetics** — Ambient, Cinematic, Uplifting, Dreamy, Melancholic, Suspense, Soundtrack, Slow Burn, Epic Layers, Live Concert, Addictive Mantra, Ethereal Pads, Airy Pads.
- **Production / Textures** — Cathedral Reverb, Wide Stereo, Midtempo, Modal Drift, Duet Glow.
- **Functional music** — Focus, Sleep, Meditation, Workout, Gaming.

Production / Textures cards use tempo, effects and arrangement contrast as vibe approximations. They do not add vocal duet/backing modes, per-voice room size, stereo-width control or real key modulation. Dynamic contrast is represented by the Slow Burn → Epic Layers build; duet/back-vocal and voice room size are approximated by Duet Glow and Cathedral Reverb.

## Song structure, genre blend and tempo

**Tags make the arrangement.** A bracket tag can carry a section name and, after `|` or `:`, a comma-separated list of styles, a tempo (`@128` or `128bpm`) and `half-time`/`double-time`:

```text
[Intro]
[Verse | lo-fi]
one two three
four five six
[Chorus: pop, synthwave]
seven eight nine
[Bridge | cinematic, half-time @90]
a slower turn
[Outro]
```

- Tags are authoritative: no hidden Intro/Outro is added when tags are present. Lines before the first tag become an implicit first section; unknown names stay neutral; tags with no lines become instrumental sections.
- Section bars come from the lines: `clamp(roundUpTo4(N × 2), 4, 16)`, with per-kind defaults when a section has no words. The total is capped at 128 bars; crowded songs fall back to one bar per line.
- Per-section styles override the global blend; a section without a style uses the global blend. Key, scale and progression stay shared.
- A section's tempo token wins; otherwise `half-time`/`double-time` scales the anchor tempo, and untagged sections use the anchor. Playback, seeking, offline render and MIDI all follow the piecewise tempo map, and MIDI gets a tempo meta event at every change.
- **Genre blend** averages the continuous musical fields (tempo, swing, envelopes, filters, levels, reverb/delay, melody density) of the selected genres, takes waveforms, chord size, progression and bass pattern from the top-weighted genre, and builds a seeded hybrid drum grid. The same blend and seed always produce the same song.
- **Full-song expansion** (`song.js`) parses plain stanzas, bracket tags and `Tag:` labels, normalizes CRLF/BOM, merges duplicate section hints and fills a 64-bar form (up to 96/128 bars) by repeating whole stanzas and adding instrumental sections. It preserves style/tempo/half-time/double-time hints, caps the expanded text at 4000 characters by trimming long lines at word boundaries, and stays deterministic for long inputs.
- **Section-aware parts**: chord stabs syncopate in verses, add off-beat lifts in choruses and thin out for a bridge breakdown; bass thins in verses and adds pickups in builds/choruses/instrumentals; arps thin in verses, ramp in pre-choruses and invert in lifts; melody density/rests ramp by section; drums thin verse hits and add chorus lifts/fills. Chorus lines reuse a cached melody/rhythm, and chorus vocals carry `double` through the phrase layers into the neural singer.

## Medley mode (legacy links)

**Medley** links from earlier versions still work as an ordered section medley:

- A `medley=id1,id2,...` share link decodes into the ordered list; the first genre is the anchor.
- Up to 15 genres are supported. Each genre owns an 8-bar section, and the song auto-extends to at least `8 + 8 × genres` bars (capped at 128).
- All sections share the anchor's key, scale and chord progression. Genre identity comes from each section's pad voicing, bass pattern, arp motion, drum groove, swing, melody density and instrument timbre.
- One melody motif is generated in the opening section and carried through the rest of the song; strong beats snap to the shared chords and the final note resolves to the tonic.
- The mix averages the selected genres' levels. The **Medley** tray is retired from the UI; the new blend chips replace it.

## Smart Chord

**Smart Chord** is the automatic harmonic guard and accompaniment layer:

- A **Chords** lane sits after Pad and plays one full, scale-appropriate chord per bar from the current progression, using the preset's triad/seventh size in a comfortable register. Higher-intensity sections get short off-beat strums.
- Strong melody beats, stressed syllables and lyric phrase endings snap to the current chord. Weak beats stay in the scale with stepwise motion, so the tune remains singable.
- Manual melody edits keep their direction: moving a strong-beat note up or down lands on the next chord tone in that direction rather than snapping back.
- Vocals mirror the corrected melody, and the final validation pass guarantees that no strong-beat note sits outside the bar's chord.
- The toggle persists locally and shares as `chords=0/1`. Turning it off leaves the Chords lane visible but empty (no layout jump), omits the MIDI Chords track and falls back to scale-only melody snapping.

## Export formats

- **WAV** — 16-bit stereo, 48 kHz, with a short reverb/release tail.
- **MP3** — 256 kbps stereo at 48 kHz, encoded offline from the same mix, including the vocal guide when a voice is enabled. Browsers cannot encode MP3 natively, so Softwave lazy-loads a vendored lamejs build only when you ask for an MP3; composition and playback never touch it.
- **MIDI** — Type-1, six tracks (eight with vocals and harmony), drums on channel 10, the vocal guide on channel 4/program 53 and harmony on channel 6/program 53. With **Smart Chord** off the Chords track is omitted, keeping the older five-track shape.

All three render from the same deterministic graph you hear, so the exported mix matches the live mixer. Audio and exports stay on-device; the MP3 encoder is the only bundled third-party runtime code and is documented in `THIRD_PARTY.md`. The optional AI lyric writer runs before composition and never touches the audio graph.

## Lyrics, guide melody, local singing voices and harmony

Lyrics mode composes an original guide melody and can optionally sing it with a compact local CHiAKi voice bank rendered offline from DiffSinger (with a built-in formant fallback):

- One note per syllable. Syllable onsets are spread across the line's whole-bar phrase on a quantized grid, the first syllable starts on the phrase downbeat, stressed syllables prefer strong beats, and the phrase leaves a short breath before the next line instead of stretching one note across it.
- The guide stays in a comfortable vocal register (roughly G3–G#5) and follows a rising/falling contour within each line, so the phrase moves with intent instead of wandering. Sustained syllables hold to the next onset, and the harmony lane can drop as low as E2 while staying on chord tones on strong beats.
- **Match words to melody** captures the current melody — including pitch edits and Smart Chord corrections — as a locked tune. Later word edits fit that tune instead of composing a new one: extra syllables split long notes, fewer syllables merge adjacent notes, and line-count changes redistribute the captured notes proportionally. Very dense lyrics report how many syllables cannot fit the 16th-note grid.
- The lock is persisted locally and shared as a compact `fit` parameter. Changing key, scale, preset, medley or length unlocks automatically; tempo, voice, diction and mix changes keep the lock.
- Structured tags place each section's lines inside that section, two bars per line by default and one bar per line when a section is crowded. Untagged songs keep the original Intro/A/B/Outro plan.
- A separate RNG fork derived from the lyrics, so different words produce different melodies and the same inputs stay reproducible.
- An eight-character melody fingerprint for provenance.
- Voice presets: **No vocals**, **Text blend**, **Soft female**, **Male voice** and **Choir** (3–5 voices), with vibrato, breath, choir-size and **Diction** controls. Diction is 75% by default and can be set from 0% (vowel-only) to 100% (strongest sampled or fallback consonant layer).
- **Style-aware guide**: the selected preset — or each medley section's genre — tunes the vocal to the music. Brighter, faster presets get stronger and longer consonant bursts, tighter/faster vibrato and shorter glides; slow, spacious presets get softer consonants, more breath, darker fallback formants, slower/deeper vibrato and gentler attacks. The mapping is derived deterministically from the preset's lead timbre, tempo, pad attack and reverb, so there is no runtime model or network call.
- **Text blend** is the quiet auto layer: when lyrics are present it switches on by itself, sits under the pad/lead at roughly 55% of the Soft female level, and leaves the melody guide audible. In bank mode it is a softly low-passed, detuned stereo pair; in fallback it uses the formant profile with extra breath. Editing the words always re-engages it, so typed text is never left silent. Choosing any other voice keeps that voice, and **No vocals** mutes the layer until the next lyric edit.
- Lead voices (**Soft female**, **Male voice**, **Choir**) sing louder and mute the melody guide automatically so the vocal leads; unmute **Melody** in the mixer to hear both, and the guide is restored when the voice is set to **No vocals** or the mode returns to Instrumental.
- Choosing a voice repairs the mix: a muted, soloed or zero-volume **Vocals** lane is un-muted, un-soloed and given its default level, and stale solos on other lanes are cleared, so the selected voice is always audible. The same repair runs on load and from share links.
- **🎤 Sing my words** turns your typed lyrics into a sung lead vocal in one click (Lyrics melody + Soft female, male or choir). It is available in the Vocal magic panel and as a shortcut in the Play step; both stay in sync. Typed words start on the quiet **Text blend** layer, so pressing the button upgrades that to a lead voice instead of switching the vocal off; pressing it again removes the vocal and keeps the lyric melody. The vocal is included in WAV/MP3/MIDI. Next to it, **🗣️ Hear words (spoken)** is a device-voice preview that is not part of the song or exports.
- If a saved or shared song would be silent (master at 0, or every lane muted/zeroed), Softwave restores an audible default mix on load and says so. If the browser blocks audio until you interact, playback no longer pretends to run: a “Tap anywhere or press any key to enable sound” prompt appears and resumes the song on the next tap or key.
- The vocal bus adds a 100 Hz high-pass, a gentle low shelf cut, a 2.6 kHz presence lift, a split-band de-esser above 5.5 kHz, light compression and an 11 kHz air shelf, keeping the vocal clear without clipping the master. The master chain is a 30 Hz high-pass → 2.5:1 glue compressor (-20 dB threshold, 18 dB knee) → soft-clip waveshaper (drive 1.15, 2× oversampling) → 16:1 limiter (-1.5 dB threshold) → 0.94 trim, exposed as `MASTER_CHAIN`. Reverb runs with a short pre-delay and 220 Hz return high-pass, and the delay feedback loop is filtered (300 Hz–6 kHz). Offline export sanitizes non-finite samples, applies a 30 ms raised-cosine fade-in and up-to-3 s fade-out, and peak-normalizes to −1 dBFS (`MASTER_CEILING` 0.891) when the master is left at its default, both boosting quiet mixes and attenuating overs.
- Vocals and harmony render as phrase buffers from the local bank: the phrase sits on the beat grid with a dynamic onset pre-roll, syllables place consonant onsets and codas around the vowel, held notes loop phase-aligned sustained vowels, diphthongs crossfade their tails, and 44.1 kHz bank samples stay in tune when playback or export runs at 48 kHz. Seeking into a phrase starts at the current syllable. Stressed syllables are accented, phrase endings get a wider vibrato and gentle decay, and full-song chorus lines are doubled by a deterministic second voice (about +6 cents, +9 ms humanized, +22 ms delayed, 34% level, with slight drift/breath/vibrato differences) before a shared 0.98 peak guard. If bank loading fails, the formant phrase fallback renders the same notes with a smooth 8-harmonic pulse, low-Q formant graphs, a soft low-pass and glides — no sawtooth oscillators — and the app shows a one-time notice. Flip It line and voice auditions await the local bank before rendering.
- A second **Harmony** vocal lane doubles the guide a diatonic third below (falling back to a sixth or octave), snaps strong beats to the current chord, stays scale-safe elsewhere and defaults to a quieter 32% level. It follows the voice automatically in lyrics mode; muting the Harmony lane disables it.
- Dedicated **Vocals** and **Harmony** lanes in the timeline and mixer, plus conditional MIDI tracks on channels 4 and 6 (both `Voice Oohs`).

This is a compact concatenative sample-bank singer, not runtime text-to-speech or voice cloning. `phonemes.js` splits each syllable into an onset, vowel and coda using a built-in lexicon of common words plus spelling rules (silent `e`/`-ed`, vowel digraphs, `qu`, soft `c`/`g`, `-tion`, and `-ed`/`-ing`/`-ly` suffixes). It maps to a 16-vowel inventory with diphthong glides rather than six letter buckets, and unstressed function words take weak forms (`the`→/ðə/, `to`→/tə/, `of`→/əv/) while common non-initial-stress words are accented on the right syllable (`be-LIEVE`). `voice.js` remains the fallback: it maps every vowel to female and male formant tables, provides the quiet Text blend and choir profiles, and answers fallback consonant cues. `neural-voice.js` loads the local CHiAKi bank (two mono 44.1 kHz WAVs: 16 vowels × 7 recorded pitches plus 24 consonant samples per voice), picks the nearest recorded pitch, and resamples by only ±2 semitones; it also applies legato portamento between close notes, lightly humanized vibrato, breath shaping, stress accents, phrase arcs, consonant preroll and coda timing, deterministic chorus doubling, and a phrase peak guard. The footer build tag and **Reload latest** button make it clear which build is running. The result is a more natural sung timbre, but timing, coarticulation, stress, irregular spellings and consonant blending remain heuristic approximations, and it is not general text-to-speech. For clarity, **Hear words (spoken)** in Words and **Say words** on a Flip It card read the text with the browser's device voice; that is spoken, uses the OS voice, always requests English, and is never part of the composition or the WAV/MP3/MIDI exports. The vocals and harmony lanes are hidden in instrumental mode. There is no live device-voice overlay; the Play-step **Sing my words** shortcut uses the exported vocal. The Flip It **Reference sample** button plays a separate pre-rendered Edge TTS comparison clip; it is never part of the composition, playback or export.

Originality is structural: no melody corpus, no lookup and no runtime network call in the composition path. The composition path does not sample a melody corpus; the singing voice uses a licensed, compact local sample bank rendered from CHiAKi, and the Flip It reference clips are separate static UI assets. The optional AI lyric writer sends only the prompt, styles and tempo to the endpoint you configure and falls back to the local lyric writer. This guarantees algorithmic generation, not legal clearance against coincidental similarity; the user remains responsible for final clearance.

## Song text

Lyrics mode uses one plain-text editor for the whole song:

- One line becomes one lyric line; a blank line starts a new section.
- Bracket-only labels such as `[Verse]` and `[Chorus 2]` are treated as structure and are not sung.
- A live hint reports lines, syllables, sections and bars per line, plus a warning when the song is longer than the arrangement can place.
- The text is stored with the other settings in `localStorage` and travels in the share link; it is capped at 4000 characters. **Compose full song** keeps the expanded 64-bar version inside the same limit by trimming long lines at word boundaries.
- No drafts or rhyme hints: the text box is the whole workflow. Nothing leaves the page.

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
npm run samples # rebuild the optional Flip It reference clips (needs edge-tts)
npm run bank    # rebuild the local CHiAKi voice bank (needs OpenUtau.Cli + singer under tools/)
```

The app is plain ES modules and static files. Serving it is recommended so the service worker can register and the local neural bank can load over HTTP; opening `index.html` directly still runs the formant fallback in most browsers.

## How it works

1. **Prompt + preset + controls** become a seed and a set of arrangement options.
2. **`composer.js`** plans sections from lyric tags (or the classic intro / A / B / A′ / outro, or one 8-bar section per legacy medley genre), blends presets, builds the piecewise tempo map, chooses chord progressions, writes full Smart Chord stabs, a motif-based melody, bass pattern, arpeggio and 16-step drums with section-aware dynamics and rhythms (verse drop, pre-chorus build, chorus lift, bridge breakdown and instrumental fills), shares cached chorus hooks, derives the doubled-chorus vocals/harmony phrase layers, applies the harmonic guard to strong beats and manual edits, and tags every note with its section genre and local seconds-per-beat so playback can resolve the right timbre and note length. Offline rendering (`render.js`) adds the preset reverb tail, sanitizes non-finite samples, applies raised-cosine master fades and peak-normalises exports to −1 dBFS when the master is left at its default.
3. **`phonemes.js`** splits syllables into onsets, vowels and codas with a common-word lexicon, English spelling rules and a 16-vowel inventory, and provides consonant articulation profiles.
4. **`lyrics.js`** parses lyric lines and syllables, attaches vowel and consonant tokens, and builds a measure-aware quantized rhythm that fills each line's whole-bar phrase.
5. **`melody.js`** captures, validates, shares and re-fits a locked melody: it splits or merges notes for new syllables, redistributes lines, and reports overflow.
6. **`neural-voice.js`** loads the local CHiAKi WAV bank and manifest with a scoped local fetch, maps syllables to sampled vowels and consonants, picks the nearest recorded pitch, folds notes into range by octaves, and synthesizes phrase buffers with sample-rate compensation, consonant preroll/coda timing, vibrato, breath and loop crossfades. If the bank is missing or fails to load, `voice.js` and the formant render path take over.
7. **`voice.js`** supplies fallback formant tables for every vowel, defines the quiet Text blend profile, normalizes voice settings including Diction, and plans choirs.
8. **`theory.js`** supplies scales, chord spelling, voice leading and pitch helpers.
9. **`instruments.js` + `effects.js`** render the parts with subtractive synths, strummed Smart Chord stabs, bank-backed or fallback vocals and harmony, consonant bursts, noise drums, a vocal bus, reverb, delay and a compressor.
10. **`flip.js` + `preview.js`** build one card per lyric line, map the playhead to syllables, and schedule short voice or reference auditions for Flip It.
11. **`speech.js`** adds the optional spoken preview: it feature-detects the device voice, cleans line text, picks a language-matching voice and queues one utterance per line. It is separate from composition, playback and exports.
12. **`engine.js`** schedules events with a 25 ms lookahead transport over the piecewise tempo map; **`render.js`** preloads the local bank once and replays the same graph in an `OfflineAudioContext` for export.
13. **`export.js`** writes a 16-bit stereo WAV or a Type-1 MIDI file; **`mp3.js`** encodes the same offline mix to a 256 kbps stereo MP3 at 48 kHz with a lazily loaded, vendored lamejs encoder.

The same seed, prompt, preset, lyrics and variation always produce the same notes. The share link stores those values in the URL fragment; nothing is sent to a server. The optional AI lyric writer sends only the request described above, and only when you press its button; unconfigured or failed requests fall back to the local writer.

## Controls

| Action | Control |
| --- | --- |
| Step navigation | Vibe / Words / Melody / Flip It / Play stepper, or the next/back buttons |
| Generate | button, `G` |
| Reroll variation | button, `R` |
| Shape melody | tap a note, then Higher / Lower / Match words to melody / New melody / Reset |
| Flip It | tap a card to flip, tap a syllable or line to seek; Hear line, Hear synth, or Reference sample |
| Play / pause | play button, `Space` |
| Stop | stop button |
| Loop | loop button, `L` |
| Seek | timeline slider, `←` / `→` (hold `Shift` for 4 beats) |
| Export | WAV / MP3 / MIDI buttons, `W` / `P` / `M` |
| Composition mode | Instrumental / Lyrics melody toggle |
| Genre blend | Type several moods in the vibe field; remove detected chips to reweight. Quick vibes cards set a single genre. Legacy `medley=` links still play. |
| Vocal guide | Voice preset (including Text blend), vibrato, breath, choir size and Diction; text blend follows lyrics automatically; **Sing my words** turns the words into the exported local-bank vocal (formant fallback), while **Hear words (spoken)** reads the text with the device voice (not exported) |
| Smart Chord | Toggle beside the composition mode; full chords and harmony guard on by default |
| Write with AI | **Write lyrics with AI** in Step 1 (fills the compose box) or **Write with AI** in Step 2 (fills the song text and refreshes the melody); settings under Song text |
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
│   ├── css/song-garden.css    candy theme, stepper, melody grid, Flip It cards, confetti
│   ├── audio/neural/          local CHiAKi voice bank WAVs + manifest
│   ├── audio/voices/          build-time Flip It Edge TTS reference clips + manifest
│   ├── favicon.svg
│   ├── icons/                 generated PNG icons + OG image
│   ├── js/                    app, state, ui, composer, flip, preview, lyrics, melody, phonemes, neural-voice, voice, ai, lyricist, engine, export, mp3
│   └── vendor/lamejs/         vendored LGPL-3.0 MP3 encoder (lazy-loaded)
├── scripts/                   serve, check, build, samples, icon generation
├── tests/                     Node test runner suites
├── 01-concept/                brief and scope
├── 02-music-design/           harmony, rhythm and instrument decisions
├── 03-arrangement/            section and lane plan
├── 04-documentation/          production report
├── 05-review/                 review notes and open items
└── versions/                  version notes
```

## Privacy

- No accounts, uploads, analytics or third-party scripts. The only bundled third-party code is a local MP3 encoder, loaded on demand for export; the neural voice bank and the Flip It comparison clips are static local audio assets.
- Tracks, lyric melodies and harmony are generated deterministically in the page. The singing path plays a local sample bank and falls back to the formant synth; Flip It reference clips are not part of the composition path.
- Settings, AI endpoint/model/key, mix, the last prompt and the whole song text live in `localStorage` under `softwave:v1`. AI settings are excluded from share links and exports.
- The service worker caches the app shell, including the vendored MP3 encoder, neural voice bank and Flip It reference clips, locally.
- The only outbound runtime request is the opt-in AI lyric call from `ai.js` to the endpoint you configure. The static check rejects other runtime network APIs in `assets/js`: `neural-voice.js` may only fetch its bundled local manifest and WAVs, and `ai.js` may only use `fetch` (no XHR, WebSocket, beacon or remote module imports). Without pressing **Write with AI** with a configured endpoint, the app never contacts a model or the network at runtime. Build-time `npm run bank` and `npm run samples` use local tools.

## Verification

```bash
npm test
npm run check
npm run build
```

`npm run check` validates JS syntax, local references, duplicate ids, module imports, manifest icons, the service-worker shell, required docs and package scripts, and rejects runtime network APIs except the scoped local bank fetch and the opt-in AI lyric client. It validates the neural bank manifest, WAV headers, sample rates, unit ranges and shell entries, plus the Flip It reference bank and `.wav`/`.mp3` server MIME types. The WAV/MP3/MIDI encoders, composer, lyrics parser, AI lyric request/sanitizer/fallback, local lyric writer, melody lock/fitting, Flip It cards/preview events, phoneme/articulation helpers, neural bank mapping/synthesis/loading, voice/formant helpers and preset palette are covered by unit tests.

## License

MIT — see `LICENSE`. The bundled MP3 encoder is LGPL-3.0; the CHiAKi-rendered voice bank and its terms are credited in `THIRD_PARTY.md`.
