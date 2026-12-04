# 04 — Production report

## Summary

Softwave was scaffolded on 2026-11-22 as a sibling to the Stillwave browser studio. The first session produced the deterministic music core (PRNG, theory, presets, composer), the Web Audio layer (instruments, effects, transport, offline render) and the WAV/MIDI encoders. The second session completed the application shell, styling, state/ui modules, PWA assets, scripts, tests and docs. The third session (2026-11-25) expanded the palette to 18 categorized presets and added the syllable-aligned lyrics melody guide. The fourth session (2026-11-26) added a fully offline lyric songwriter: sections, per-line syllable counts, an original rhyme bank, clickable rhyme hints and named local drafts. The fifth session (2026-11-27) added optional local formant vocal guides with female, male and choir presets, a vocals lane, voice-aware mix/timeline/export and share/persistence support. The sixth session (2026-11-28/29) made the vocal controls always visible, added an auto-switch to lyrics mode when a voice is chosen, ducked the melody guide automatically while a voice sings, and added a calibrated vocal makeup-gain stage so the solo voice is audible without clipping. The seventh session (2026-12-01) replaced the structured songwriter with one whole-song text box, made vocals opt-in, added line/syllable/section and overflow hints, and removed the draft and rhyme modules. The eighth session (2026-12-01) expanded the palette to 35 presets across four categories, adding modern/pop, soundtrack, ambient-pad, live/concert and production-texture cards with prompt aliases. The ninth session (2026-12-02) added multi-genre medley mode: up to 15 ordered genres share one key, scale, tempo and anchor progression, each owns an 8-bar section with its own groove and timbre, one motif carries across the song, the song auto-extends to fit, and the mix/share link/playback resolve per genre. The tenth session (2026-12-02) added full-song MP3 export at 192 kbps stereo, including the vocal guide, with a lazy-loaded vendored lamejs encoder, progress/status UI, the `P` shortcut, third-party notices and service-worker v11. The eleventh session (2026-12-02) repaired silent formant vocals after voice selection: the mix now un-mutes and restores the Vocals lane and clears stale solos on load, share links and voice changes; the melody-guide duck no longer leaves a soloed lane; playback position survives regeneration; exports rebuild from current form values; and the service worker moved to v12. The twelfth session (2026-12-03) added approximate consonant articulation for the formant voices: `phonemes.js` splits syllables into onset/vowel/coda, the vocal synth adds unpitched consonant bursts and formant transitions, a persisted **Diction** control (default 60%, 0% = vowel-only) shapes the effect, and share links, lyrics data, tests and service-worker v13 were updated. The thirteenth session (2026-12-03/04) added the auto-blended **Text blend** voice and the **Smart Chord** layer: typed lyrics become a quiet, chord-aware formant layer by default, a vocal bus adds high-pass/presence/compression, and a new Chords lane writes full scale-appropriate chords per bar while a harmonic guard keeps strong melody beats, phrase endings and manual edits inside the chord. The Chords lane is wired through the mixer, timeline, legend, share link (`chords=0/1`), MIDI export and the offline render; service-worker v14 caches the new MP3 module. The fourteenth session (2026-12-04) added **Match words to melody**: the melody step can capture the current/edited tune as a persisted lock, later lyric edits are fitted to it by splitting, merging or redistributing notes, pitch edits survive word changes, and a compact `fit` share parameter plus automatic structural unlock keep the lock honest.

## What was built

- `assets/js/seed.js` — mulberry32 PRNG with string hashing, forks and weighted picks.
- `assets/js/theory.js` — scales, chords, voicings, pitch helpers.
- `assets/js/presets.js` — 35 categorized presets, prompt parsing, title generation.
- `assets/js/phonemes.js` — syllable onset/vowel/coda splitting, digraph and Dutch/English spelling heuristics, and consonant articulation profiles.
- `assets/js/lyrics.js` — lyric line parsing, syllable estimation, vowel and consonant tokens, rhythm planning and melody fingerprints.
- `assets/js/melody.js` — melody lock capture, validation, compact share encoding and word-to-melody fitting with split, merge and line redistribution.
- `assets/js/voice.js` — voice presets including Text blend, formant tables, vowel heuristics, choir plans and voice-setting normalisation including Diction.
- `assets/js/composer.js` — section planning, pad/Smart Chord stabs/bass/arp/melody/vocals/drums, harmonic guard for strong beats and edits, lyrics guide melody, deterministic flatten.
- `assets/js/instruments.js` — subtractive synths, strummed chord stabs, formant vocal synthesis with makeup gain, consonant articulation, formant transitions, choir stacking and drums.
- `assets/js/effects.js` — reverb, delay, high-pass, compressor, per-lane sends, a vocal bus with high-pass/presence/compression and Chords routing.
- `assets/js/engine.js` — lookahead transport with loop, pause, seek and mix updates.
- `assets/js/render.js` — offline render for export.
- `assets/js/export.js` — 16-bit WAV and Type-1 MIDI writers with a conditional Chords track and a conditional vocals track.
- `assets/js/mp3.js` — lazy 192 kbps MP3 encoder with progress reporting, backed by a vendored lamejs build.
- `assets/vendor/lamejs/` — unmodified LGPL-3.0 MP3 encoder, loaded only during MP3 export.
- `assets/js/state.js` — defaults, normalisation, persistence, voice settings, automatic Text blend selection, guide-duck and voice-mix activation helpers, Smart Chord state, and share hashes.
- `assets/js/ui.js` — grouped presets, dynamic mixer, tags, timeline canvas, toasts.
- `assets/js/app.js` — wiring, whole-song text and voice controllers, shortcuts, install prompt, export flow.
- `index.html`, `assets/css/*` — responsive pastel studio UI with dark-mode tokens and vocal-guide controls.
- PWA shell: manifest, service worker (v15), favicon and generated PNG icons.
- Scripts: static server, integrity checker with JS syntax validation, site build, icon generator.
- Tests: seed, theory, composer, presets, lyrics, phonemes, voice, export, mp3, medley and state suites.
- Docs: concept, music design, arrangement, this report and review.

## Verification performed

```bash
node scripts/make-icons.mjs
npm test
npm run check
npm run build
node scripts/serve.mjs   # checked with a local HTTP request
```

Unit suites (113 tests) cover determinism, musical bounds, prompt mapping, preset categories and aliases, medley planning, whole-song lyric parsing, lyric rhythm, melody lock/fitting (split, merge, line redistribution and grid overflow), phoneme splitting and consonant profiles, vowel/formant helpers, Diction normalisation and propagation, Text blend auto-selection and profile level, Smart Chord lane/harmony/toggle and share round-trips, voice normalisation, choir level balance, guide auto-mute, voice-mix activation, voice-aware hash round-trips, storage and the WAV/MP3/MIDI encoders including conditional Chords/Vocals tracks. The checker validates JS syntax, HTML references, ids, imports, manifest icons, service-worker shell entries, required files and package scripts, and rejects runtime network APIs in `assets/js`. A headless Firefox smoke run (temporary harness, removed afterwards) confirmed the canvas renders, presets update the track, transport/mute/seek controls respond and the help dialog opens with no runtime errors. A later headless screenshot pass at 390, 768 and 1440 px confirmed the grouped preset browser, lyrics mode, mixer and export render in both instrumental and lyrics modes; this pass caught and fixed a desktop column gap and cramped mixer labels. A headless Firefox pass against the built site also verified the v4 service worker: it registers, serves edited HTML immediately on reload (network-first) and falls back to the cached shell when the server is stopped. A final pre-0.8.0 headless pass exercised the retired songwriter end to end: open lyrics mode, type a line (live syllable count and rhyme chips), click a rhyme, add and reorder sections, change a section type, paste via the raw-text toggle, save a named draft, reload and confirm both lyrics and drafts persist. A headless Firefox screenshot of a shared lyrics URL with `voice=choir` confirmed the vocal-guide controls, the six-lane timeline with a populated vocals lane, the extra mixer strip, the voice tag and the layout at 1440 px. This was a visual pass only; it did not verify audible vocal quality. The sixth-session headless Chromium pass (service workers blocked) confirmed that the Voice selector is visible on first load in Instrumental mode, choosing Choir switches to Lyrics melody, typing lyrics adds the Vocals lane and mutes Melody automatically, selecting **No vocals** restores Melody, selecting Male ducks it again, and returning to Instrumental restores the melody and removes the vocals lane, all with no console or page errors. An offline render pass measured vocal-only output after the makeup change: female peak 0.25/RMS 0.038, male 0.33/0.044 and choir 0.26/0.025, with the full mix peaking at 0.74 and no clipping. A later headless Chromium pass for the voice-mix repair confirmed that a persisted muted, soloed and zero-volume Vocals lane is repaired on load (48% volume, no mute or solo), and that muting Vocals, soloing Melody and then choosing another voice un-mutes and restores the vocals while clearing both solos, with no console or page errors. The twelfth-session headless Chromium pass (12/12 checks) confirmed the Diction slider persists at 0 and 100%, all three voices select, and offline renders with Diction add high-frequency consonant energy without clipping: female peak 0.80, male 0.78 and choir 0.79, with no console or page errors. The thirteenth-session headless Chromium pass (16/16 checks) confirmed the Text blend chip and select, automatic Text blend after typing lyrics, the Vocals and Chords mixer lanes, No vocals and manual blend overrides, the Smart Chord toggle on/off with the Chords lane staying visible, and offline vocal-only renders where Text blend is audible (RMS 0.108, peak 0.455) and quieter than Soft female (RMS 0.155), with no console or page errors. The fourteenth-session headless Chromium pass (39/39 checks) confirmed the melody lock end to end: a 10-note canonical line locks with its stored context, post-lock pitch edits survive fewer words (6 notes), more words (12 notes) and a line-count change (10 notes), overflow is reported for dense lyrics, Reset clears pitch edits while keeping the lock, Unlock and New melody clear it, tempo changes keep it, preset changes auto-unlock it, and a fresh-context share link restores the locked pitches with no console or page errors.

## Not verified

- Real speaker playback, browser autoplay policy behaviour and perceived loudness.
- Formant vocal timbre, intelligibility, consonant naturalness, choir balance and vocal/melody masking in a real browser; the automated suites only verify the data and synthesis graph.
- Light/dark theme switching and full interaction layout checks in Chrome and Firefox.
- Service-worker upgrade from a pre-existing stale cache in a real user profile (the v4 install, network-first reload and offline fallback were verified headlessly; later versions add the voice, phoneme, MP3 and Smart Chord modules).
- WAV/MP3/MIDI files opened in a DAW or player, including the conditional Chords and vocals MIDI tracks and MP3 vocal balance.
- Lyric line/syllable alignment, vowel mapping and the melody fingerprint in a real browser.
- Whole-song text overflow, bracket-label handling and the live line/syllable/section hint in a real browser profile.

These are marked **NOT TESTED** and need a human pass. See `05-review/review.md`.

## Decisions

- No runtime dependencies except an optional vendored LGPL-3.0 MP3 encoder, loaded only for MP3 export; composition and playback remain dependency-free and on-device.
- App at the project root, numbered docs around it, matching AI-Studio convention.
- Seed is derived from the prompt unless the user supplies one; variation is a separate reroll counter.
- Share state lives in the URL fragment so it never reaches a server.
- Icons are generated from code with a tiny PNG encoder, avoiding image-tool dependencies.
- Lyrics keep the melody lane as a guide. When a voice is enabled, its notes are copied into a separate vocals lane so the two can be balanced independently.
- Text blend is a quiet automatic layer, not a replacement for the lead voices: it keeps the guide audible and lets a manual voice or No vocals choice stick.
- Smart Chord is one new Chords lane plus a harmonic guard, rather than a rewrite of the pad. The guard treats the shared progression as authority, preserves edit direction, and can be switched off without hiding the lane.
- Vocals use formant synthesis rather than samples, neural models or a hosted service. Diction adds approximate consonant bursts and formant transitions by design; phoneme timing and coarticulation are not modelled.
- The vocals lane is hidden in instrumental mode but stays visible (empty) in lyrics mode with **No vocals**, avoiding layout jumps when the user auditions voices.
- Originality is enforced by construction (no corpus, lookup, sampling or network) and surfaced as a melody fingerprint; it is not a legal guarantee against coincidental similarity.
