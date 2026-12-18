# Softwave — project brief

## Goal

Build a simpler, local alternative to prompt-driven music services: one prompt box in, one original sketch out — instrumental with a Smart Chord harmony layer, a melody guide for your own lyrics, or an optional local CHiAKi neural-bank vocal version of that guide with sampled consonants, formant fallback, a diatonic harmony lane and a quiet auto-blended text layer — with no account, upload or API key. The result should feel immediate, sound intentional and be reproducible from a seed.

## Audience

- Someone who wants background music for a video, study session or prototype without opening a full DAW.
- A creator who wants a starting point they can export as WAV, MP3 or MIDI and keep working on.
- Anyone who prefers private, on-device tools.

## Scope

In scope:

- One prompt field with 35 preset chips grouped into subgenres, atmospheres, production textures and functional music, plus key, scale, tempo and length controls.
- An optional **Medley** mode that combines up to 15 ordered genres into one song: the first genre anchors the key, scale, tempo and progression, each genre owns an 8-bar section with its own groove and timbre, and the length auto-extends to fit.
- Deterministic composition: sections, pads, full Smart Chords, bass, arpeggio, melody and drums.
- **Smart Chord** on by default: a rhythmic full-chord lane plus a harmonic guard that snaps strong melody beats, stressed syllables and phrase endings to the current chord, keeps weak beats scale-safe, and preserves the direction of manual melody edits.
- A lyrics mode that turns lines and syllables into an original, syllable-aligned guide melody, plus **Match words to melody**: a captured tune is locked and later word edits are fitted to it.
- Optional local CHiAKi neural-bank vocals on that guide: **Text blend**, soft female, male or choir, with vibrato, breath, choir-size and Diction controls and dedicated vocals and harmony lanes. The bank ships as two local 44.1 kHz WAVs (16 vowels × 7 recorded pitches and 24 consonants per voice) rendered offline from CHiAKi (DiffSinger); the runtime picks the nearest recorded pitch and resamples at most ±2 semitones. Text blend switches on automatically with lyrics, sits under the music and keeps the melody guide audible; lead voices duck the guide. Diction mixes sampled onset/coda consonants around the vowel. The guide is style-aware: each preset or medley section derives consonant strength/length, vibrato rate/depth/onset, breath, glide and attack from its lead timbre, tempo, pad and reverb, so the vocal follows the music without a runtime model. Phrases place onsets ahead of the beat, loop phase-aligned vowels, crossfade diphthong tails and keep 44.1/48 kHz pitch and timing. If the bank cannot load, the previous formant path (with glottal source, formants and legato attacks) is the fallback; harmony doubles the guide a diatonic third or sixth below at a quieter default level.
- One whole-song text editor: one line per lyric line, blank lines between sections, bracket labels treated as structure, live line/syllable/section counts and an overflow warning.
- A playful five-step Song Garden flow (vibe → words → melody → flip it → play) with a candy design system, emoji preset cards, voice chips and confetti feedback.
- **Flip It** line cards: one flip card per lyric line, syllable highlighting and click-to-seek, actual line/voice auditions, and a separate, clearly labeled build-time Edge TTS reference bank for comparison. Reference clips are static local MP3s and never enter the composition, playback or exports.
- **Sing my words**: the Vocal magic panel and the Play step both switch the typed lyrics into a sung lead vocal using the local CHiAKi voice bank (Lyrics melody + Soft female) in one click, upgrading the automatic Text blend rather than switching it off. The two controls stay in sync, the vocal is included in WAV/MP3/MIDI, and turning it off keeps the lyric melody without a vocal.
- **Spoken preview**: **Hear words (spoken)** in Words and **Say words** on Flip It cards read the lyrics with the browser's device voice so the text itself is intelligible. It pauses playback, is not part of the vocal mix, and never enters the composition or the WAV/MP3/MIDI exports.
- Interactive melody shaping: tap a generated syllable note and move it higher or lower by scale steps, reroll or reset; edits follow playback, exports and share links. Unlocked edits reset when the words change. **Match words to melody** locks the shaped tune, then new words split, merge or redistribute the locked notes to fit while preserving its pitch/rhythm contour.
- Real-time playback with play/pause, stop, seek, loop and a master volume.
- A dynamic arrangement timeline and mixer (six instrumental lanes including Chords, plus vocals and harmony in lyrics mode) with volume, mute and solo.
- WAV (16-bit stereo), MP3 (256 kbps stereo, vocals included) and MIDI (Type-1, six tracks or eight with vocals and harmony) export.
- Persistence of settings, mix, prompt and lyrics; a share link using URL parameters.
- Installable PWA shell with offline caching.
- Unit tests, a static check and a deployable `_site/` build.

Out of scope:

- Neural music generation, runtime neural singing synthesis, voice cloning, covers or licensed song imitation. The local CHiAKi bank is a compact pre-rendered phonetic sample bank, not a general text-to-speech model or a claim of human-level intelligibility; the formant synth remains the fallback. The Flip It reference bank is a static comparison aid and is not part of the song.
- Accounts, cloud storage, collaboration or a backend.
- Mobile-native apps or DAW plugin formats.
- General-purpose sample libraries or downloaded instruments; only the compact local CHiAKi vocal bank ships.

## Design principles

1. **One box, one button.** The prompt is the hero; everything else is optional tuning.
2. **Instant and private.** Composition and rendering stay in the page.
3. **Reproducible.** Same inputs produce the same notes; share links carry the seed.
4. **Musical, not random.** Theory, motifs and section arcs do the work, not noise.
5. **Legible.** The timeline and mixer should explain what the listener is hearing.

## Architecture

Vanilla ES modules with no runtime dependencies except an optional vendored MP3 encoder (`lamejs`, LGPL-3.0) that is loaded only for MP3 export. Pure modules (`seed`, `theory`, `presets`, `lyrics`, `melody`, `phonemes`, `neural-voice`, `voice`, `flip`, `composer`, `export`, `mp3`, `state`) are testable in Node. Browser-only modules (`app`, `ui`, `preview`, `engine`, `render`, `instruments`, `effects`) are kept thin and deterministic where possible. The CHiAKi vocal bank is rendered separately at development time via `npm run bank` using OpenUtau.Cli and the singer under git-ignored `tools/`; the optional Flip It reference bank is built separately with Edge TTS via `npm run samples`. There is no runtime model call or external network request; the bundled bank is fetched from the same origin.

The app follows the AI-Studio convention: deployable app at the project root, numbered production docs around it, and no changes to `.opencode/`, agents or pipelines.

## Status

`beta` — implementation complete for the scope above. Unit tests, static check and build pass. Real browser audio, visual layout and install flow are **NOT TESTED** automatically and need a human review; see `05-review/review.md`.

## Acceptance criteria

- [x] A new track can be generated from a prompt and a preset.
- [x] The preset palette is grouped and every preset builds a valid arrangement.
- [x] Medley mode combines up to 15 ordered genres with one anchor key/scale/tempo/progression, one 8-bar section per genre, per-genre timbre, an averaged mix and a shareable `medley` parameter.
- [x] Medley auto-extends the song to fit every genre, carries one melody motif across sections and resolves the final note to the tonic.
- [x] Lyrics mode produces a deterministic, syllable-aligned guide melody whose onsets fill each line's whole-bar phrase, start on the downbeat, favour strong beats for stressed syllables and leave a breath before the next line; the guide stays in a lower vocal register (G3–G#5) and follows a rising/falling contour.
- [x] Local CHiAKi bank voices sing lyric vowels with Text blend, female, male and choir presets plus vibrato, breath, choir size and an adjustable Diction layer for sampled consonants, with automatic formant fallback if the bank is unavailable.
- [x] Text blend switches on automatically with lyrics, sits below the lead voices, keeps the melody guide audible, and a manual voice or No vocals choice overrides it.
- [x] The vocal selector is always reachable, switches to lyrics mode on selection and ducks the melody guide automatically while a lead voice sings.
- [x] Smart Chord writes full chords per bar, keeps strong melody beats and phrase endings in harmony, and leaves weak beats scale-safe.
- [x] Manual melody edits on strong beats move to the next chord tone in the edited direction; Smart Chord off falls back to scale-only edits.
- [x] Syllables are split into onset/vowel/coda phonemes with a 16-vowel inventory, diphthong glides and a common-word lexicon; Diction adds sampled consonant onsets/codas (or fallback consonant cues) while 0% keeps the vowel-only guide.
- [x] Pronunciation-style parameters follow the preset/medley genre (consonants, formant colour, vibrato, breath, glide, envelope) via a deterministic `vocalStyleFor(preset)` mapping.
- [x] One plain-text editor accepts the whole song, counts lines, syllables and sections, and ignores bracket section labels.
- [x] Long songs report how many lines fit the arrangement.
- [x] The Song Garden stepper walks vibe, words, melody, Flip It and play without losing the player, mixer or audio state.
- [x] Flip It renders one card per lyric line, flips lines with unplaceable overflow, maps the playhead to the active syllable, seeks on tap, and previews a line with the current synth voice.
- [x] Flip It auditions use the actual local-bank/formant voice path, while the separate Edge TTS reference bank is a labeled static MP3 comparison that never enters playback or export.
- [x] Hear words / Say words read the lyrics with the browser device voice, pause playback, and never enter the composition, playback or exports.
- [x] Sing my words is available from both Words and Play, switches the typed text to the exported local-bank vocal (formant fallback), and keeps the lyric melody when vocals are turned off.
- [x] Melody edits move notes by scale steps, clamp to the playable range, mirror to vocals and round-trip through the `mel` share parameter.
- [x] **Match words to melody** captures the current/edited melody, fits later word edits to it by splitting or merging notes, redistributes lines, reports overflow and round-trips through the `fit` share parameter.
- [x] A locked melody auto-unlocks when key, scale, preset, medley or length changes, while tempo, voice and mix changes keep it.
- [x] The same seed and options rebuild the same notes.
- [x] Melody generation uses no corpus, lookup, sampling or network call; the vocal bank is a static local phonetic asset and the Flip It reference bank is separate from composition.
- [x] Play/pause, stop, seek, loop and master volume work in the transport code.
- [x] Mixer changes update the live mix and the exported mix.
- [x] The vocals and harmony lanes appear only in lyrics mode and add two MIDI tracks when vocals are enabled; the Chords track is omitted when Smart Chord is off.
- [x] WAV, MP3 and MIDI encoders produce structurally valid files in tests.
- [x] MP3 export renders the full mix with the vocal when a voice is enabled, using a lazily loaded vendored encoder.
- [x] Settings survive a reload via `localStorage`.
- [x] Share links round-trip prompt, seed, mode, lyrics and musical settings.
- [x] App shell, manifest, icons and service worker are present and checked.
- [x] Human passes playback, vocal timbre, Flip It, export and PWA checks in Chrome/Firefox (confirmed 2026-12-11).
