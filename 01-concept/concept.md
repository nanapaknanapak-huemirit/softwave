# 01 — Concept

## One line

A pastel, single-page sketch studio that turns a short mood prompt into a complete instrumental loop with a Smart Chord harmony layer — or a syllable-aligned melody guide, optionally voiced by a local CHiAKi singing voice with formant fallback or a quiet auto-blended text layer, for your lyrics — in seconds.

## Problem

Prompt-to-music services are impressive but heavy: accounts, credits, uploads, opaque models and long waits. For a quick background bed or a musical starting point, that is more machinery than the task needs.

## Answer

Softwave writes music algorithmically instead of generating audio with a hosted model. A seeded random generator, a small library of chord progressions and a motif-based composer produce an arrangement that a Web Audio synth kit can play and render. Singing uses a compact pre-rendered local CHiAKi voice bank with a formant fallback. Everything is local, instant and repeatable.

## Experience

1. Type a mood (or leave the poetic placeholder).
2. Pick a preset chip from the subgenre, atmosphere or functional groups; adjust key, scale, tempo or length if wanted. Turn on **Medley** to combine up to 15 ordered genres into one song.
3. Optionally switch to **Lyrics melody** and paste one lyric line per row. **Smart Chord** stays on by default and keeps strong beats and manual edits inside the harmony.
4. Flip through the lyric cards in **Flip It** to hear a line, audition the current voice or compare a labeled Edge TTS reference clip. The reference clip is a separate static preview, never part of the song.
5. Pick a voice — **Text blend**, soft female, male, choir or none — and tune vibrato, breath, choir size and Diction. The voices use the local CHiAKi bank; Diction shapes sampled consonants. Text blend follows lyrics automatically and sits quietly under the music; lead voices duck the melody guide so they lead. The controls stay visible in both modes, and picking a lead voice switches to Lyrics melody.
6. Press **Generate**. The track appears with a title, timeline and stats, and starts playing.
7. Reroll for another variation of the same seed.
8. Balance the lanes in the mixer, including the conditional vocals lane.
9. Export WAV, MP3 or MIDI, or copy a share link that reproduces the track, lyrics and voice settings.

## What makes it "simpler than Suno"

- No sign-in, no queue, no credits.
- One prompt box and one primary button.
- A curated palette of 35 presets, grouped into subgenres, atmospheres, production textures and functional music, instead of an unbounded genre list.
- An optional medley that combines up to 15 of those presets into one harmonically consistent, section-by-section song.
- Deterministic: the same link always returns the same composition.
- Lyrics become an original, syllable-aligned melody guide — not sampled or looked up from another creator.
- A compact local CHiAKi voice bank (plus a formant fallback) can sing the guide's vowels and sampled consonants on-device, with no runtime models, melody sampling or network calls, including an automatic quiet text blend. The optional Flip It Edge TTS reference bank is a separate, static comparison aid.
- Smart Chord writes full, scale-appropriate chords and acts as a harmonic guard for melody and manual edits.
- Exports are playable in any DAW.

## Non-goals

Runtime neural singing synthesis, general text-to-speech, voice cloning, covers, a social feed or a marketplace. The local voice is a compact pre-rendered phonetic sample bank with sampled consonants and a formant fallback; it does not offer intelligible general TTS or replace a human singer. The Flip It reference bank is only a static listening comparison, not a vocal model or a sampled instrument. Softwave is a sketchbook, not a production suite.
