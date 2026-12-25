# 03 — Arrangement

## Sections

Two planners share the same lane rules:

- **Tagged songs** use the bracket tags in the song text. Each tag is a section; its words decide the bars (`clamp(roundUpTo4(N × 2), 4, 16)`), and a tag with no words uses a per-kind default (intro/outro/pre-chorus/bridge/breakdown 4; verse/chorus/drop/instrumental 8). The total is capped at 128 bars; crowded songs fall back to one bar per line. Lines before the first tag form an implicit first section. Tags are authoritative, so no hidden intro/outro is added.
- **Untagged songs** normalise the requested length to multiples of four bars between 8 and 128: 8 bars become two halves (A, B); 12–15 bars get a short intro/outro and one middle block; 16+ bars get a 4-bar intro, 4-bar outro and 4- or 8-bar middle blocks named A, B, A2, B2, A3, B3.
- Intensity rises from Intro → Verse → Chorus, varies through the middle and drops for the Outro. Each section gets a small deterministic jitter.

## Full-song expansion

`assets/js/song.js` powers **Compose full song**. It parses plain lines, bracket tags and `Tag:` labels, normalizes CRLF/BOM, merges duplicate section hints, classifies repeated stanzas as the chorus when untagged, and builds a 64–96-bar Suno-like form (Intro · Verse · Pre-Chorus · Chorus · Verse · Pre-Chorus · Chorus · Bridge · Instrumental · Final Chorus · Outro by default). It preserves style, tempo and half/double-time hints, turns tag-only sections into instrumental breaks, repeats whole stanzas and filler cycles instead of cycling individual lines, and keeps the expanded text within 4000 characters by trimming long lines at word boundaries. Output is deterministic and capped at 128 bars.

Repeated chorus sections share one cached melody/rhythm (keyed by normalized line text and phrase length), so the hook returns intact while surrounding sections change. Chord stabs, bass, arpeggio, instrumental melody and drums react to section kind: verse patterns thin and syncopate, pre-choruses ramp, choruses add off-beat lifts and fuller parts, bridges drop to a sparse breakdown, and instrumentals add octave/fill accents.

## Tempo map

Every section has its own tempo. A tag may set an absolute tempo (`@128`/`128bpm`) or scale the anchor with `half-time`/`double-time`; otherwise the section uses the anchor tempo. `applySectionTiming()` stores each section's `startBeat`, `startSecond` and `secondsPerBeat`, and the arrangement exposes `beatToSeconds()`, `secondsToBeat()` and `secondsPerBeatAt()` for the transport, offline render, previews and UI. `duration` is the sum of the section durations, not `totalBeats × anchor secondsPerBeat`.

## Genre blend

A global blend is built from the prompt's detected genres (or the user's chip weights). It averages continuous fields (tempo, swing, envelopes, filters, levels, reverb/delay, melody density), takes discrete fields (waveforms, chord size, progression, bass pattern, scale) from the top-weighted genre, and builds a seeded hybrid drum grid by choosing each step from a weighted genre. Per-section tag styles replace the global blend for that section. Legacy `medley=` links map to the ordered section planner below.

## Lanes

| Lane | Role | Register | Entry rule |
| --- | --- | --- | --- |
| Pad | Harmony bed | C3–G5 | Always plays |
| Chords | Full Smart Chord stabs | C3–E5 | Smart Chord on (lane stays visible but empty when off) |
| Bass | Root motion | C1–E3 | Intensity ≥ 0.42 |
| Arp | Motion/texture | G3–C7 | Intensity ≥ preset threshold |
| Melody | Hook / lyric guide | C4–G6 (lyric guide G3–G#5) | Intensity ≥ preset threshold |
| Vocals | Local CHiAKi voice bank or Text blend (formant fallback) | G3–G#5 (male −1 octave) | Lyrics mode + voice ≠ none |
| Drums | Pulse | — | Intensity ≥ preset threshold |

Pad chords are one per bar. The Chords lane plays a full chord per bar with off-beat strums at higher intensity, acting as the harmonic reference for Smart Chord. Bass and arp are 16-step patterns. Melody phrases are two bars. Drums are per-bar patterns plus fills.

In lyrics mode the Melody lane carries the vocal guide. Untagged lyrics are placed in phrases after the Intro and before the Outro, two bars by default or one bar when the arrangement is crowded. Tagged lyrics are placed inside their own section, so a chorus starts where the `[Chorus]` tag says it does; overflowing lines are reported per section. The guide uses one note per syllable and is monophonic. Each line's syllable onsets are spread across its whole-bar phrase on a quantized grid, starting on the phrase downbeat, favouring strong beats for stressed syllables, and ending with a short breath before the next line. The guide stays in the vocal register (MIDI 55–80) and follows one of five rising/falling contours so each line moves instead of drifting. Sustained syllables extend to the next onset, and the Harmony lane may drop to E2 while remaining chord- and scale-safe. When a voice is enabled, the same notes are copied into a separate Vocals lane and a diatonic Harmony lane; the guide and each vocal layer can be mixed or muted independently. The Diction setting controls sampled onset/coda consonants around the sung vowel without changing the note data. The local CHiAKi bank picks the nearest recorded vowel pitch (at most ±2 semitones of resample) and folds notes outside its register by octaves; the female bank covers MIDI 55–79 and the male bank 43–67. If the bank cannot load, the formant path renders the same notes with approximate consonant bursts and formant transitions. In bank mode, lead layers use pitched sampled vowels, stereo layers for choir/blend and per-note velocity accents; the formant fallback keeps its glottal source, high-note F1 tuning and phrase envelope. With **No vocals**, the Vocals and Harmony lanes remain visible but empty.

While a lead voice sings non-empty lyrics, the Melody strip is muted automatically so the vocal is not masked by an identical guide line. **Text blend** is exempt: it stays under the music and leaves the melody guide audible. The mute is tracked with `guideAutoMuted`, restored when the voice is set to **No vocals**, when the mode returns to Instrumental, or when the lyrics are cleared, and released if the user touches the Melody mute or solo controls (the next voice or mode change may duck again). The vocal synth also has a makeup gain so the solo voice lands near the melody level instead of sitting about 10 dB under it.

When a melody is locked with **Match words to melody**, the Melody lane reuses the captured note contour instead of composing from the new words. Same line counts keep their captured phrase slots; changed line counts redistribute the captured notes proportionally across the new lines. Pitch edits still apply to the locked notes, vocals mirror the fitted result, and the harmonic guard still covers manual edits. The lock is dropped automatically when key, scale, preset, medley or length changes.

The harmonic guard runs after melody generation and after manual edits. Every strong beat (even integer beats), stressed syllable and lyric phrase ending is snapped to a chord tone from the bar's progression; weak beats remain scale tones. A final pass repeats the check on the finished melody, and vocals copy the corrected pitches. Manual edits preserve direction by choosing the nearest chord tone above or below the original note.

## Timeline

The canvas shows six instrumental lanes (including Chords), plus Vocals and Harmony lanes in lyrics mode. Pitched notes are blocks positioned by beat and pitch range; drum hits are small dots offset by drum type. Section names and boundaries sit above the lanes, bar grid lines below them. A vertical amber playhead follows playback and seeking.

## Mixer

Six strips normally: Pad, Chords, Bass, Arp, Melody, Drums. Lyrics mode adds Vocals and Harmony strips, even when no voice is selected, so the layout stays stable. The Chords strip stays visible when Smart Chord is off, so the layout does not jump. Each has a volume fader plus mute and solo. The any-solo rule applies: if any lane is soloed, only soloed lanes are audible. Changes are smoothed with short gain targets and applied to the offline render as well.

## Export lengths

WAV duration = the sum of each section's `bars × 4 × 60 / tempo` plus a 3-second tail for reverb and release. MP3 encodes the same rendered buffer at 256 kbps stereo (48 kHz), including the vocals and harmony layers when a voice is enabled, with the encoder loaded only for that export. MIDI uses 480 PPQ, a tempo meta event at every tempo change, six tracks in instrumental mode (pad, chords, bass, arp, melody, drums), a seventh Vocals track on channel 4/program 53 and an eighth Harmony track on channel 6/program 53 when lyrics and a voice are enabled. Smart Chord off omits the Chords track. Drums stay on channel 10 and the melody guide keeps its "Vocal Melody" name in lyrics mode.

Before export, `render.js` runs `finalizeBuffer()`: it zeroes non-finite samples, applies a raised-cosine 30 ms fade-in and up-to-3 s fade-out, and peak-normalizes to `MASTER_CEILING` (0.891, −1 dBFS) when the master is at its default, attenuating overs as well as boosting quiet mixes. `effects.js` exposes `MASTER_CHAIN` for the 30 Hz high-pass → 2.5:1 glue compressor (−20 dB threshold, 18 dB knee) → soft-clip waveshaper (drive 1.15, 2× oversampling) → 16:1 limiter (−1.5 dB threshold) → 0.94 trim path.

## Vocal doubling and expression

In full-song arrangement, chorus sections mark their vocal notes `double` and the flag is copied through `flatten()`. `neural-voice.js` renders a second deterministic wet voice at +6 cents, level 0.34, +9 ms humanization (plus a per-note timing spread), +22 ms delay, a shifted noise seed and slightly stronger breath/weaker vibrato; the dry and wet voices are summed and peak-guarded at 0.98. Lead phrases also accent stressed syllables, shape phrase gain, add a gentle decay across sustained notes and grow/delay vibrato on phrase endings.
