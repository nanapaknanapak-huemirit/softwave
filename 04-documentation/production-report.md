# 04 — Production report

## Summary

Softwave was scaffolded on 2026-11-22 as a sibling to the Stillwave browser studio. The first session produced the deterministic music core (PRNG, theory, presets, composer), the Web Audio layer (instruments, effects, transport, offline render) and the WAV/MIDI encoders. The second session completed the application shell, styling, state/ui modules, PWA assets, scripts, tests and docs. The third session (2026-11-25) expanded the palette to 18 categorized presets and added the syllable-aligned lyrics melody guide. The fourth session (2026-11-26) added a fully offline lyric songwriter: sections, per-line syllable counts, an original rhyme bank, clickable rhyme hints and named local drafts. The fifth session (2026-11-27) added optional local formant vocal guides with female, male and choir presets, a vocals lane, voice-aware mix/timeline/export and share/persistence support. The sixth session (2026-11-28/29) made the vocal controls always visible, added an auto-switch to lyrics mode when a voice is chosen, ducked the melody guide automatically while a voice sings, and added a calibrated vocal makeup-gain stage so the solo voice is audible without clipping. The seventh session (2026-12-01) replaced the structured songwriter with one whole-song text box, made vocals opt-in, added line/syllable/section and overflow hints, and removed the draft and rhyme modules. The eighth session (2026-12-01) expanded the palette to 35 presets across four categories, adding modern/pop, soundtrack, ambient-pad, live/concert and production-texture cards with prompt aliases. The ninth session (2026-12-02) added multi-genre medley mode: up to 15 ordered genres share one key, scale, tempo and anchor progression, each owns an 8-bar section with its own groove and timbre, one motif carries across the song, the song auto-extends to fit, and the mix/share link/playback resolve per genre.

## What was built

- `assets/js/seed.js` — mulberry32 PRNG with string hashing, forks and weighted picks.
- `assets/js/theory.js` — scales, chords, voicings, pitch helpers.
- `assets/js/presets.js` — 35 categorized presets, prompt parsing, title generation.
- `assets/js/lyrics.js` — lyric line parsing, syllable estimation, vowel tokens, rhythm planning and melody fingerprints.
- `assets/js/voice.js` — voice presets, formant tables, vowel heuristics, choir plans and voice-setting normalisation.
- `assets/js/composer.js` — section planning, pad/bass/arp/melody/vocals/drums, lyrics guide melody, deterministic flatten.
- `assets/js/instruments.js` — subtractive synths, formant vocal synthesis with makeup gain, choir stacking and drums.
- `assets/js/effects.js` — reverb, delay, high-pass, compressor, per-lane sends including vocals.
- `assets/js/engine.js` — lookahead transport with loop, pause, seek and mix updates.
- `assets/js/render.js` — offline render for export.
- `assets/js/export.js` — 16-bit WAV and Type-1 MIDI writers with a conditional vocals track.
- `assets/js/state.js` — defaults, normalisation, persistence, voice settings, automatic guide-duck helper and share hashes.
- `assets/js/ui.js` — grouped presets, dynamic mixer, tags, timeline canvas, toasts.
- `assets/js/app.js` — wiring, whole-song text and voice controllers, shortcuts, install prompt, export flow.
- `index.html`, `assets/css/*` — responsive pastel studio UI with dark-mode tokens and vocal-guide controls.
- PWA shell: manifest, service worker (v10), favicon and generated PNG icons.
- Scripts: static server, integrity checker with JS syntax validation, site build, icon generator.
- Tests: seed, theory, composer, presets, lyrics, voice, export and state suites.
- Docs: concept, music design, arrangement, this report and review.

## Verification performed

```bash
node scripts/make-icons.mjs
npm test
npm run check
npm run build
node scripts/serve.mjs   # checked with a local HTTP request
```

Unit suites (71 tests) cover determinism, musical bounds, prompt mapping, preset categories and aliases, whole-song lyric parsing, lyric rhythm, vowel/formant helpers, voice normalisation, choir level balance, guide auto-mute, voice-aware hash round-trips, storage and encoders. The checker validates JS syntax, HTML references, ids, imports, manifest icons, service-worker shell entries, required files and package scripts, and rejects runtime network APIs in `assets/js`. A headless Firefox smoke run (temporary harness, removed afterwards) confirmed the canvas renders, presets update the track, transport/mute/seek controls respond and the help dialog opens with no runtime errors. A later headless screenshot pass at 390, 768 and 1440 px confirmed the grouped preset browser, lyrics mode, mixer and export render in both instrumental and lyrics modes; this pass caught and fixed a desktop column gap and cramped mixer labels. A headless Firefox pass against the built site also verified the v4 service worker: it registers, serves edited HTML immediately on reload (network-first) and falls back to the cached shell when the server is stopped. A final pre-0.8.0 headless pass exercised the retired songwriter end to end: open lyrics mode, type a line (live syllable count and rhyme chips), click a rhyme, add and reorder sections, change a section type, paste via the raw-text toggle, save a named draft, reload and confirm both lyrics and drafts persist. A headless Firefox screenshot of a shared lyrics URL with `voice=choir` confirmed the vocal-guide controls, the six-lane timeline with a populated vocals lane, the extra mixer strip, the voice tag and the layout at 1440 px. This was a visual pass only; it did not verify audible vocal quality. The sixth-session headless Chromium pass (service workers blocked) confirmed that the Voice selector is visible on first load in Instrumental mode, choosing Choir switches to Lyrics melody, typing lyrics adds the Vocals lane and mutes Melody automatically, selecting **No vocals** restores Melody, selecting Male ducks it again, and returning to Instrumental restores the melody and removes the vocals lane, all with no console or page errors. An offline render pass measured vocal-only output after the makeup change: female peak 0.25/RMS 0.038, male 0.33/0.044 and choir 0.26/0.025, with the full mix peaking at 0.74 and no clipping.

## Not verified

- Real speaker playback, browser autoplay policy behaviour and perceived loudness.
- Formant vocal timbre, intelligibility, choir balance and vocal/melody masking in a real browser; the automated suites only verify the data and synthesis graph.
- Light/dark theme switching and full interaction layout checks in Chrome and Firefox.
- Service-worker upgrade from a pre-existing stale cache in a real user profile (the v4 install, network-first reload and offline fallback were verified headlessly; v5 adds the voice module and v6 the ducking/makeup changes).
- WAV/MIDI files opened in a DAW, including the conditional vocals MIDI track.
- Lyric line/syllable alignment, vowel mapping and the melody fingerprint in a real browser.
- Whole-song text overflow, bracket-label handling and the live line/syllable/section hint in a real browser profile.

These are marked **NOT TESTED** and need a human pass. See `05-review/review.md`.

## Decisions

- Zero runtime dependencies to keep the project portable and private.
- App at the project root, numbered docs around it, matching AI-Studio convention.
- Seed is derived from the prompt unless the user supplies one; variation is a separate reroll counter.
- Share state lives in the URL fragment so it never reaches a server.
- Icons are generated from code with a tiny PNG encoder, avoiding image-tool dependencies.
- Lyrics keep the melody lane as a guide. When a voice is enabled, its notes are copied into a separate vocals lane so the two can be balanced independently.
- Vocals use formant synthesis rather than samples, neural models or a hosted service. Diction is approximate by design; consonants and phoneme timing are not modelled.
- The vocals lane is hidden in instrumental mode but stays visible (empty) in lyrics mode with **No vocals**, avoiding layout jumps when the user auditions voices.
- Originality is enforced by construction (no corpus, lookup, sampling or network) and surfaced as a melody fingerprint; it is not a legal guarantee against coincidental similarity.
