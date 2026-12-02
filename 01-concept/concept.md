# 01 — Concept

## One line

A pastel, single-page sketch studio that turns a short mood prompt into a complete instrumental loop — or a syllable-aligned melody guide, optionally sung by a local formant voice, for your lyrics — in seconds.

## Problem

Prompt-to-music services are impressive but heavy: accounts, credits, uploads, opaque models and long waits. For a quick background bed or a musical starting point, that is more machinery than the task needs.

## Answer

Softwave writes music instead of generating audio with a neural network. A seeded random generator, a small library of chord progressions and a motif-based composer produce an arrangement that a tiny Web Audio synth kit can play and render. Everything is local, instant and repeatable.

## Experience

1. Type a mood (or leave the poetic placeholder).
2. Pick a preset chip from the subgenre, atmosphere or functional groups; adjust key, scale, tempo or length if wanted. Turn on **Medley** to combine up to 15 ordered genres into one song.
3. Optionally switch to **Lyrics melody** and paste one lyric line per row.
4. Pick a vocal guide — none, soft female, male or choir — and tune vibrato, breath and choir size. The controls stay visible in both modes; picking a voice switches to Lyrics melody, and the melody guide ducks automatically so the voice leads.
5. Press **Generate**. The track appears with a title, timeline and stats, and starts playing.
6. Reroll for another variation of the same seed.
7. Balance the lanes in the mixer, including the conditional vocals lane.
8. Export WAV or MIDI, or copy a share link that reproduces the track, lyrics and voice settings.

## What makes it "simpler than Suno"

- No sign-in, no queue, no credits.
- One prompt box and one primary button.
- A curated palette of 35 presets, grouped into subgenres, atmospheres, production textures and functional music, instead of an unbounded genre list.
- An optional medley that combines up to 15 of those presets into one harmonically consistent, section-by-section song.
- Deterministic: the same link always returns the same composition.
- Lyrics become an original, syllable-aligned melody guide — not sampled or looked up from another creator.
- A small formant synth can voice the guide's vowels on-device, with no models, samples or network calls.
- Exports are playable in any DAW.

## Non-goals

Neural singing, intelligible diction, voice cloning, covers, a social feed or a marketplace. The built-in voices are vowel-shaped formant guides; they do not articulate consonants or replace a human singer. Softwave is a sketchbook, not a production suite.
