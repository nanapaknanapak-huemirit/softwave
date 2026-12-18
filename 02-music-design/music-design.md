# 02 — Music design

## Palette

Thirty-five presets each define a tempo, scale, chord progression, instrument envelope, drum grid, bass pattern and mix levels. They are grouped so the list stays navigable, and they are deliberately distinct at first listen.

### Subgenres / Micro-genres

| Preset | Tempo | Scale | Progression | Character |
| --- | --- | --- | --- | --- |
| Lo-fi | 76 | Dorian | i–IV–vii–IV | Dusty seventh chords, swing, soft drums |
| Chill | 96 | Major | I–V–vi–IV | Warm groove, light percussion |
| Synthwave | 108 | Minor | i–VI–III–VII | Saw bass, sixteenth arpeggio, gated claps |
| City Pop | 104 | Major | I–vi–IV–V | Glossy sunset funk, moving bass |
| Downtempo | 82 | Dorian | i–VI–iv–V | Mellow after-hours sway |
| Trip-hop | 88 | Minor | i–VI–III–VII | Smoky, heavy backbeat |
| Vaporwave | 68 | Lydian | I–IV–V–I | Hazy mall nostalgia, detuned pads |
| Pop | 112 | Major | I–V–vi–IV | Bright hook-first chords and claps |
| Viral Pop | 124 | Minor | i–VI–III–VII | Short-form hook rush, punchy claps |
| Cinematic Lo-Fi | 78 | Minor | i–iv–VII–iv | Dusty score, slow strings and beat |
| EDM Ambient | 118 | Minor | i–VI–III–VII | Four-on-the-floor under wide pads |
| Synth Layers | 100 | Dorian | i–iv–v–iv | Stacked detuned saws and climbing arps |

### Atmospheres / Mood aesthetics

| Preset | Tempo | Scale | Progression | Character |
| --- | --- | --- | --- | --- |
| Ambient | 56 | Lydian | I–IV–V–I | Long pads, huge reverb, sparse events |
| Cinematic | 84 | Minor | i–VI–III–VII | Patient build, tom fills, wide screen |
| Uplifting | 120 | Major | I–V–vi–IV | Bright arps, four-on-the-floor |
| Dreamy | 70 | Lydian | I–V–IV–VI | Floating, weightless air |
| Melancholic | 72 | Minor | i–iv–VI–III | Bittersweet, bare, unhurried |
| Suspense | 60 | Harmonic minor | i–ii°–VI–i | Tense low drone, sparse hits |
| Soundtrack | 92 | Harmonic minor | i–VI–III–VII | Hybrid score, toms and big space |
| Slow Burn | 72 | Minor | i–iv–VI–III | Patient build, long attacks |
| Epic Layers | 90 | Harmonic minor | i–VI–III–VII | Big-screen stacks and final-act drums |
| Live Concert | 96 | Major | I–V–vi–IV | Stage-size reverb and tom accents |
| Addictive Mantra | 88 | Dorian | i–iv–iv–i | Hypnotic motif and repeating arp |
| Ethereal Pads | 60 | Lydian | I–IV–V–I | Weightless shimmer, no drum pulse |
| Airy Pads | 58 | Major | I–V–IV–vi | Spacious major pad, almost no percussion |

### Production / Textures

| Preset | Tempo | Scale | Progression | Character |
| --- | --- | --- | --- | --- |
| Cathedral Reverb | 64 | Lydian | I–IV–V–I | Huge tail, near-silent space |
| Wide Stereo | 104 | Major | I–V–vi–IV | Detuned pan-and-delay sheen |
| Midtempo | 76 | Dorian | i–iv–v–iv | Clean 70–80 BPM pocket |
| Modal Drift | 86 | Mixolydian | I–V–ii–vi | Circling chords, suggested modulation |
| Duet Glow | 84 | Major | I–V–vi–IV | Lead and arp trade phrases |

### Functional music

| Preset | Tempo | Scale | Progression | Character |
| --- | --- | --- | --- | --- |
| Focus | 90 | Dorian | i–iv–V–VI | Neutral, non-distracting motion |
| Sleep | 50 | Lydian | I–IV–I–V | Drowsy, almost no percussion |
| Meditation | 48 | Major | I–V–I–IV | Still, near-beatless drone |
| Workout | 128 | Minor | i–VI–III–VII | Driving four-on-the-floor |
| Gaming | 140 | Mixolydian | I–IV–v–VI | Kinetic chiptune-flavoured arps |

Scale, key, tempo and length can override the preset. `auto` keeps the preset's scale.

## Harmony

- `theory.js` holds seven-note scales: major, natural minor, Dorian, Mixolydian, Lydian and harmonic minor.
- Chords are stacked scale thirds; voicings are shifted by octaves until they sit inside a target register.
- The pad plays one chord per bar, with an upper duplicate pair in high-intensity sections.
- The **Chords** lane plays one full chord per bar from the same progression, fitted to a comfortable register with a short strum. Higher-intensity sections add off-beat hits so the layer is rhythmic rather than another sustained pad.
- Bass follows a 16-step root/fifth/octave pattern and is constrained to a low register.
- The melody prefers chord tones on strong beats and steps diatonically elsewhere.
- **Smart Chord** (default on) is the harmonic authority: strong beats, stressed syllables and lyric phrase endings snap to chord tones, weak beats stay in the scale, and a final validation pass guarantees strong-beat notes are chord tones. Manual edits on strong beats snap to the nearest chord tone in the edited direction, so an upward nudge cannot fall back to the original note. With Smart Chord off, the Chords lane stays empty and edits only use scale snapping.

## Melody and motif

- Each instrumental phrase is two bars long.
- A phrase is stored as a motif; odd phrases repeat it with small mutations.
- Chord tones anchor strong beats; weak beats are freer.
- Rests and note density are controlled by the preset's `melody` settings.

## Genre blend, structure tags and tempo

- The prompt detects every matching genre and produces weighted entries. `blendPresets()` averages continuous fields (tempo, swing, ADSR/cutoff/level/detune, melody density/rest, reverb/delay, lane levels), takes discrete fields (waveforms, chord size, scale, progression, bass pattern, octaves, arp order) from the top-weighted genre, and chooses each 16-step drum cell from a weighted genre with the seeded RNG. The blend id encodes the weights, so the same blend is stable across renders and share links.
- Brackets in the song text define sections. `[Chorus: pop, synthwave]` and `[Verse | lo-fi @90]` both parse; `half-time`/`double-time` scale the anchor. Tags are authoritative, lines before the first tag form an implicit section, and tags without words become instrumental sections.
- Bars per section come from the line count, with per-kind defaults and a 128-bar cap. Per-section styles override the global blend; key, scale and progression stay shared.
- Tempo is per section. `applySectionTiming()` stores start beats/seconds and each section's seconds-per-beat; the transport, preview, offline render and MIDI all resolve time through `beatToSeconds()`/`secondsToBeat()`. Each flattened event carries its local `secondsPerBeat` so note holds, strums and vocal glides use the right duration, and `encodeMidi()` writes a tempo meta event at every change.
- Every composed note carries a `genreId`. `Kit.presetFor(event)` resolves pad, bass, arp and lead parameters from the arrangement's `presets` map, so a section sounds like its genre or local blend.
- Legacy `medley=` links still use `planMedleySections()`: up to 15 genres, the first as anchor, 8-bar sections and a shared harmonic spine. The medley tray is retired; the blend chips replace it.

## Lyrics melody guide

- Lyrics mode writes an original guide melody. The melody lane stays the guide so playback, mixing, WAV and MIDI keep working even with vocals disabled.
- When a voice is enabled, the guide notes are copied into separate vocals and harmony lanes so each layer can be balanced, muted or exported independently. With **Text blend**, the copied notes keep the melody guide audible instead of ducking it.
- `lyrics.js` splits the text into non-empty lines and estimates syllables with a vowel-group heuristic. Hyphenated words are summed; the UI shows the live line and syllable count.
- Untagged lyrics place each line in a two-bar phrase after the intro and before the outro. Too many lines fall back to one bar per line and report the overflow.
- Tagged lyrics place each section's lines inside that section's bars, so the chorus starts exactly where the tag says. Per-section overflow is reported.
- One note is placed per syllable on a quantized grid that fills the line's whole-bar phrase. The first syllable lands on the phrase downbeat, onsets spread across the full phrase instead of clustering at the start, stressed syllables prefer integer/strong beats, and the final note ends before the next line so the phrase breathes. The guide stays in a lower vocal register (MIDI 55–80) and follows a rising/falling contour within each line, so phrases move with intent rather than wandering. Word-initial syllables and strong beats are more likely to land on chord tones; weak syllables move diatonically.
- **Match words to melody** captures the current melody as a lock in `melody.js`. Each locked note stores beat, duration, MIDI pitch and source line. On later lyric edits the notes are re-fitted: extra syllables split long notes, fewer syllables merge adjacent notes, and a changed line count redistributes the captured notes proportionally by syllable weight. The 16th-note grid is the floor, so overflow is reported instead of creating unplayable durations.
- A lock keeps absolute pitches. Changing key, scale, preset, medley or length clears it automatically with a toast; tempo, voice, diction and mix changes keep it. Locks persist in `localStorage` and as a compact `fit` share parameter, while pitch edits stay in `mel`.
- Even lines generate a fresh contour and odd lines mutate the previous motif, which keeps the guide singable without sounding random.
- The lyric RNG is a fork seeded from the preset and a hash of the words, so different lyrics or presets produce different melodies while the same inputs and seed stay reproducible.
- Originality is structural: there is no melody corpus, no lookup, no melody sampling in the composition and no network call. The singing voice uses a compact local CHiAKi phonetic sample bank rendered at development time; the optional Flip It Edge TTS reference bank is a separate static UI asset and is never used by the composer, transport or exporters. The arrangement exposes an eight-character melody fingerprint derived from the seed, lyrics and melodic intervals. This guarantees algorithmic generation; it is not a legal guarantee against coincidental similarity, and the user remains responsible for final clearance.
- Syllable counting is approximate for irregular English words. The hint is a guide, not a pronunciation dictionary.

## Local voice bank and formant fallback

- `phonemes.js` maps each syllable to an onset, vowel and coda. It uses a built-in lexicon of common lyric words plus English spelling rules for silent final `e` and `-ed`, vowel digraphs, r-coloured vowels, `qu` → `k`+`w`, soft `c`/`g`, `-tion`/`-sion`, and `-ed`/`-ing`/`-ly` suffixes. The vowel set has 16 symbols (`iy ih ey eh ae aa ao ow uh uw ah er schwa` plus the diphthongs `ay aw oy`); plain Dutch spellings (`ij`, `ui`, `eu`, `oe`, `ou`, `ie`, `ooi`, `ee`, `oo`) map to the nearest English vowel. Diphthongs carry a glide target. Syllabification reuses the same nuclei, so Flip It and the melody editor show real spellings (`hel·lo`, `to·night`).
- `assets/audio/neural/` ships `manifest.json` and two mono 44.1 kHz 16-bit WAVs rendered offline from CHiAKi (DiffSinger) with OpenUtau.Cli (`npm run bank`). Each voice has 16 vowels at seven recorded pitches four semitones apart — female MIDI 55–79, male MIDI 43–67 — plus 24 consonants rendered once in CV context. Vowels are trimmed to steady whole periods and normalized to 0.16 RMS with a 0.8 peak ceiling; consonants are normalized to per-class target peaks of 0.24–0.34. Build tooling and the singer stay under git-ignored `tools/`; only the rendered WAVs and manifest ship.
- `neural-voice.js` loads the bank once with local `fetch()` and an `OfflineAudioContext` at 44.1 kHz. It picks the nearest recorded vowel pitch and resamples by at most ±2 semitones; notes outside the bank fold into range by octaves. Read rates account for bank-vs-output sample rate, so live 44.1 kHz and exported 48 kHz playback keep the same pitch and timing.
- Vowel notes loop phase-aligned with a whole-period crossfade for long holds. Diphthongs/glides replace the tail with a crossfade into the glide vowel. Phrase onset consonants pre-roll backwards before the beat (capped at 0.36 s); coda consonants sit at the end of the note and truncate when the note is too short. A phrase peak guard scales buffers that exceed 0.98.
- **Diction** (0–100%, default 60%) controls the sampled consonant level around the vowel; at 0% the voice is vowel-only, and at 100% sampled onsets and codas are strongest. Vibrato starts after a per-note delay and reaches roughly ±7–14 cents at the default control range; breath adds filtered noise. Per-preset style scales consonant length/level, breath, vibrato delay/depth and attack/release.
- The **Choir** preset stacks 3–5 bank layers (female or male according to each layer's profile), detuned, panned and delayed slightly; per-layer level scales by `sqrt(3 / size)`. **Text blend** is a soft low-passed, detuned stereo pair at roughly 55% of the Soft female level. The voice map keeps `plan.formantType === "male"` on the male bank and female/blend layers on the female bank.
- If the manifest/WAV fetch or decode fails, `neuralVoiceFor()` returns null and the existing formant path renders the same notes: sawtooth source plus sine body through three band-pass formants, vowel/male tables, onset/coda bursts and formant transitions, delayed vibrato LFO, breath noise, choir stacks and phrase glides. The fallback is deterministic and requires no fetch.
- The vocal bus adds a 110 Hz high-pass, a 2.6 kHz presence lift and gentle compression before the reverb/delay sends, so the quiet blend and the louder lead voices share one consistent balance point controlled by the Vocals fader.
- The vocal controls are always visible. Selecting a lead voice while in Instrumental mode switches to Lyrics melody and focuses the lyric editor; selecting **No vocals** leaves the mode unchanged. While a lead voice sings non-empty lyrics, the melody guide is muted automatically and the persisted `guideAutoMuted` flag records that the mute was automatic; **No vocals**, Instrumental mode, clearing lyrics or a manual Melody mute/solo touch restores/releases it. Text blend leaves the guide audible.
- The vocals and harmony lanes exist only in lyrics mode, even when the voice is set to **No vocals**, so the layout does not jump when the user enables a voice. Instrumental mode hides both lanes entirely. Harmony doubles each vocal note a diatonic third/sixth below, snaps strong beats to the current chord, defaults to 32% and can be muted independently.
- MIDI adds a seventh `Vocals` track (channel 4, program 53) and an eighth `Harmony` track (channel 6, program 53) only when lyrics are present and a voice is enabled; the melody guide remains track four and Chords is track six (channel 5). With Smart Chord off the Chords track is omitted.
- The bank is a compact phonetic sample player, not general text-to-speech or voice cloning. Pronunciation, stress, coarticulation and irregular spellings stay heuristic; runtime playback makes no model call and no network request beyond loading the local bundled files.

## Rhythm

- Drums use 16-step patterns with `x` (normal) and `X` (accent) hits.
- Swing offsets eighth-note offbeats for presets such as lo-fi, chill, trip-hop and city pop.
- Humanisation adds a few milliseconds of timing jitter and ±6% velocity variation.
- Fills appear at bar 4 boundaries and at section ends when intensity is high enough.
- Sections fade instruments in by intensity: bass enters before arps, drums before melody in sparse presets, and so on.

## Timbre

- Pads: three detuned oscillators through a low-pass filter.
- Bass: body oscillator plus a sine sub, filtered.
- Arp: short plucked envelope with a filter sweep.
- Lead: filtered oscillator with a slow vibrato LFO on longer notes.
- Vocals: local CHiAKi bank phrases (nearest-pitch resampled vowel loops, sampled consonant onsets/codas, glide-tail crossfades, vibrato/breath, phrase peak guard) with a stereo panner per layer; fallback uses sawtooth/body sines through formant band-pass filters, consonant bursts/transitions and glides.
- Drums: sine kick, noise snare/clap/hat/perc/crash and a pitched tom.
- Effects: convolution reverb from a generated impulse, tempo-aware delay send, high-pass, compressor and master gain.

## Why algorithmic

The goal is a musical result that is transparent, free and fast. A constrained generation system with theory-aware rules produces more reliable arrangements than unconstrained randomness, and it can be rebuilt exactly from a seed.
