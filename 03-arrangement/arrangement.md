# 03 — Arrangement

## Sections

Length is normalised to multiples of four bars between 8 and 128.

- **8 bars**: two halves (A, B).
- **12–15 bars**: short intro and outro with one middle block.
- **16+ bars**: 4-bar intro, 4-bar outro and 4- or 8-bar middle blocks named A, B, A2, B2, A3, B3.
- Intensity rises from Intro → A → B, varies through the middle and drops for the Outro. Each section gets a small deterministic jitter.

## Lanes

| Lane | Role | Register | Entry rule |
| --- | --- | --- | --- |
| Pad | Harmony bed | C3–G5 | Always plays |
| Bass | Root motion | C1–E3 | Intensity ≥ 0.42 |
| Arp | Motion/texture | G3–C7 | Intensity ≥ preset threshold |
| Melody | Hook / lyric guide | C4–G6 | Intensity ≥ preset threshold |
| Vocals | Formant vowel guide | C4–G6 (male −1 octave) | Lyrics mode + voice ≠ none |
| Drums | Pulse | — | Intensity ≥ preset threshold |

Pad chords are one per bar. Bass and arp are 16-step patterns. Melody phrases are two bars. Drums are per-bar patterns plus fills.

In lyrics mode the Melody lane carries the vocal guide. Each lyric line is placed in a phrase after the Intro and before the Outro, two bars by default or one bar when the arrangement is crowded. The guide uses one note per syllable and is monophonic. When a voice is enabled, the same notes are copied into a separate Vocals lane; the synth guide and the formant voice can be mixed or muted independently. With **No vocals**, the Vocals lane remains visible but empty.

While a voice sings non-empty lyrics, the Melody strip is muted automatically so the vocal is not masked by an identical guide line. The mute is tracked with `guideAutoMuted`, restored when the voice is set to **No vocals**, when the mode returns to Instrumental, or when the lyrics are cleared, and released if the user touches the Melody mute or solo controls (the next voice or mode change may duck again). The vocal synth also has a makeup gain so the solo voice lands near the melody level instead of sitting about 10 dB under it.

## Timeline

The canvas shows five instrumental lanes, plus a sixth Vocals lane in lyrics mode. Pitched notes are blocks positioned by beat and pitch range; drum hits are small dots offset by drum type. Section names and boundaries sit above the lanes, bar grid lines below them. A vertical amber playhead follows playback and seeking.

## Mixer

Five strips normally: Pad, Bass, Arp, Melody, Drums. Lyrics mode adds a Vocals strip, even when no voice is selected, so the layout stays stable. Each has a volume fader plus mute and solo. The any-solo rule applies: if any lane is soloed, only soloed lanes are audible. Changes are smoothed with short gain targets and applied to the offline render as well.

## Export lengths

WAV duration = `bars × 4 × 60 / tempo` plus a 3-second tail for reverb and release. MIDI uses 480 PPQ, a tempo meta event, five tracks in instrumental mode (pad, bass, arp, melody, drums) and a sixth Vocals track on channel 4/program 53 when lyrics and a voice are enabled. Drums stay on channel 10 and the melody guide keeps its "Vocal Melody" name in lyrics mode.
