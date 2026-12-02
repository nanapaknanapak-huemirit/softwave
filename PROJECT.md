# Softwave — project brief

## Goal

Build a simpler, local alternative to prompt-driven music services: one prompt box in, one original sketch out — instrumental, a melody guide for your own lyrics, or an optional formant-vocal version of that guide — with no account, upload or API key. The result should feel immediate, sound intentional and be reproducible from a seed.

## Audience

- Someone who wants background music for a video, study session or prototype without opening a full DAW.
- A creator who wants a starting point they can export as WAV or MIDI and keep working on.
- Anyone who prefers private, on-device tools.

## Scope

In scope:

- One prompt field with 35 preset chips grouped into subgenres, atmospheres, production textures and functional music, plus key, scale, tempo and length controls.
- An optional **Medley** mode that combines up to 15 ordered genres into one song: the first genre anchors the key, scale, tempo and progression, each genre owns an 8-bar section with its own groove and timbre, and the length auto-extends to fit.
- Deterministic composition: sections, chords, bass, arpeggio, melody and drums.
- A lyrics mode that turns lines and syllables into an original, syllable-aligned guide melody.
- Optional local formant vocals on that guide: soft female, male or choir, with vibrato, breath and choir-size controls and a dedicated vocals lane. Vocals are off by default; selecting a voice switches to lyrics mode, and the melody guide is ducked automatically while a voice sings.
- One whole-song text editor: one line per lyric line, blank lines between sections, bracket labels treated as structure, live line/syllable/section counts and an overflow warning.
- A playful four-step Song Garden flow (vibe → words → melody → play) with a candy design system, emoji preset cards, voice chips and confetti feedback.
- Interactive melody shaping: tap a generated syllable note and move it higher or lower by scale steps, reroll or reset; edits follow playback, exports and share links and reset when the words change.
- Real-time playback with play/pause, stop, seek, loop and a master volume.
- A dynamic arrangement timeline and mixer (five instrumental lanes, plus vocals in lyrics mode) with volume, mute and solo.
- WAV (16-bit stereo) and MIDI (Type-1) export.
- Persistence of settings, mix, prompt and lyrics; a share link using URL parameters.
- Installable PWA shell with offline caching.
- Unit tests, a static check and a deployable `_site/` build.

Out of scope:

- Neural audio generation, intelligible singing, voice cloning, covers or sampled vocal libraries. The built-in voices are formant vowel guides, not a singer.
- Accounts, cloud storage, collaboration or a backend.
- Mobile-native apps or DAW plugin formats.
- Sample libraries or downloaded instruments.

## Design principles

1. **One box, one button.** The prompt is the hero; everything else is optional tuning.
2. **Instant and private.** Composition and rendering stay in the page.
3. **Reproducible.** Same inputs produce the same notes; share links carry the seed.
4. **Musical, not random.** Theory, motifs and section arcs do the work, not noise.
5. **Legible.** The timeline and mixer should explain what the listener is hearing.

## Architecture

Vanilla ES modules, zero runtime dependencies. Pure modules (`seed`, `theory`, `presets`, `lyrics`, `voice`, `composer`, `export`, `state`) are testable in Node. Browser-only modules (`app`, `ui`, `engine`, `render`, `instruments`, `effects`) are kept thin and deterministic where possible.

The app follows the AI-Studio convention: deployable app at the project root, numbered production docs around it, and no changes to `.opencode/`, agents or pipelines.

## Status

`beta` — implementation complete for the scope above. Unit tests, static check and build pass. Real browser audio, visual layout and install flow are **NOT TESTED** automatically and need a human review; see `05-review/review.md`.

## Acceptance criteria

- [x] A new track can be generated from a prompt and a preset.
- [x] The preset palette is grouped and every preset builds a valid arrangement.
- [x] Medley mode combines up to 15 ordered genres with one anchor key/scale/tempo/progression, one 8-bar section per genre, per-genre timbre, an averaged mix and a shareable `medley` parameter.
- [x] Medley auto-extends the song to fit every genre, carries one melody motif across sections and resolves the final note to the tonic.
- [x] Lyrics mode produces a deterministic, syllable-aligned guide melody.
- [x] Formant voices sing lyric vowels with female, male and choir presets plus vibrato, breath and choir size.
- [x] The vocal selector is always reachable, switches to lyrics mode on selection and ducks the melody guide automatically while a voice sings.
- [x] Writing song text enables the lyric guide without starting a vocal; vocals require an explicit voice choice.
- [x] One plain-text editor accepts the whole song, counts lines, syllables and sections, and ignores bracket section labels.
- [x] Long songs report how many lines fit the arrangement.
- [x] The Song Garden stepper walks vibe, words, melody and play without losing the player, mixer or audio state.
- [x] Melody edits move notes by scale steps, clamp to the playable range, mirror to vocals and round-trip through the `mel` share parameter.
- [x] The same seed and options rebuild the same notes.
- [x] Melody generation uses no corpus, lookup, sampling or network call.
- [x] Play/pause, stop, seek, loop and master volume work in the transport code.
- [x] Mixer changes update the live mix and the exported mix.
- [x] The vocals lane appears only in lyrics mode and adds a sixth MIDI track when vocals are enabled.
- [x] WAV and MIDI encoders produce structurally valid files in tests.
- [x] Settings survive a reload via `localStorage`.
- [x] Share links round-trip prompt, seed, mode, lyrics and musical settings.
- [x] App shell, manifest, icons and service worker are present and checked.
- [ ] Human passes playback, vocal timbre, export and PWA checks in Chrome/Firefox.
