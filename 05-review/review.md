# 05 — Review

## Automated checks

| Check | Result |
| --- | --- |
| `npm test` | pass (82 tests, including the voice/formant, guide-duck, expanded palette and medley suites) |
| `npm run check` | pass (now includes JS syntax validation) |
| `npm run build` | pass |
| Static server responds | pass (HTTP 200 for `/` and modules) |
| Icon generation | pass |
| Headless interaction smoke | pass (14 checks: canvas paint, presets, transport toggles, mute, seek, help dialog, no runtime errors) — predates the categorized palette and lyrics mode |
| Headless layout screenshots | pass (1440, 768 and 390 px; instrumental and lyrics modes; grouped presets, mixer labels, no column gaps) |
| Preset palette coverage | pass (35 presets, four categories, prompt aliases; every preset builds an arrangement) |
| Song text unit coverage | pass (bracket labels, stanza counts, CRLF handling, opt-in vocals) |
| Song text browser pass | pending (whole-song box, live hint, overflow warning and cap need a human/headless pass) |
| Voice unit coverage | pass (normalisation, vowel groups, one vowel per syllable, formant tables, deterministic choir plans, vocals lane/MIDI track) |
| Headless vocal layout | pass (Firefox screenshot at 1440 px: lyrics + choir URL, vocal controls, six-lane timeline, vocals mixer strip and voice tag render; no audio check) |
| Always-visible voice controls | pass (headless Chromium: selector visible on first load in Instrumental; Choir switches to Lyrics melody) |
| Guide auto-duck | pass (headless Chromium: typing lyrics adds the Vocals lane and mutes Melody; No vocals restores it; Male ducks again; Instrumental restores it; no console errors) |
| Vocal makeup gain | pass (offline render: female peak 0.25/RMS 0.038, male 0.33/0.044, choir 0.26/0.025; full mix peak 0.74) |
| Service-worker v4 | historical pass (headless Firefox: registers, serves edited HTML on reload, offline fallback keeps the shell; stale-profile upgrade pending) |
| Service-worker v8 | historical pass (cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v9 | historical pass (cache name and shell updated; no browser upgrade pass yet) |
| Medley unit coverage | pass (planning, 5/8/15-genre builds, auto-extension, shared key/tempo/progression, tonic resolution, per-genre timbre resolution, state/share round-trip, legacy links) |
| Medley browser pass | pending (toggle, tray reorder, section preview, auto-extension notice and per-section timbre need a human/headless pass) |
| Service-worker v10 | pending (new medley shell and UI; no browser upgrade pass yet) |

## Human checks still required

These are **NOT TESTED** by automation and should be confirmed before calling the project `approved`:

1. **Playback** — press Play in Chrome and Firefox; confirm sound, no clicks at loop boundaries, and that pause/resume keeps position.
2. **Autoplay policy** — press Generate from a fresh page and confirm the track starts (the click is a user gesture).
3. **Seeking** — drag the timeline while playing; the playhead should jump without runaway audio.
4. **Mixer** — mute and solo each lane, including Vocals in lyrics mode; exported WAV should match the live mix.
5. **WAV export** — open the file in a DAW or media player; confirm duration, stereo, levels and vocal balance.
6. **MIDI export** — open in a DAW; confirm five tracks in instrumental mode, six with vocals, tempo, drums on channel 10, sensible notes, a "Vocal Melody" track and a "Vocals" track on channel 4/program 53.
7. **Persistence** — change prompt/preset/mix/lyrics/voice, reload, confirm they return.
8. **Share link** — copy the link, open in a new session, confirm the same title, seed, mode, lyrics and voice controls.
9. **Responsive layout** — screenshots pass at 390 px, 768 px and 1440 px; still confirm light/dark mode and real interaction at those widths.
10. **PWA** — install, go offline, reload; the shell should still open.
11. **Accessibility** — keyboard-only pass, focus visibility, dialog focus trap, timer/slider labels, mode-toggle labels.
12. **Preset palette** — every one of the 35 chips selects, regenerates and shows the correct group, including the Production / Textures cards.
13. **Lyrics mode** — toggle the mode, paste a whole song with blank-line sections, confirm the live line/syllable/section hint, phrase placement after the intro, overflow warning when lines do not fit, and a stable fingerprint for the same lyrics and seed.
14. **Formant vocals** — from a fresh load confirm the default is **No vocals**; pick Soft female, Male and Choir and confirm the app switches to Lyrics melody; move vibrato, breath and choir size; confirm the Vocals lane appears, the melody guide is muted automatically and returns with **No vocals**, and the vocal is audible without clipping.
15. **Originality notice** — confirm the lyrics note is visible and the network panel shows no requests during generation, vocal playback or export.
16. **Song text edge cases** — paste bracket labels such as `[Verse]` and `[Chorus 2]`; confirm they are treated as structure and are not sung, and that long songs show the overflow warning.
17. **Character cap** — type or paste beyond 2000 characters and confirm the counter warns and the field stays capped.
18. **Medley** — turn on Medley, add five genres, reorder them, confirm the anchor badge and section preview, that the length auto-extends to at least 48 bars, that each section changes timbre/groove, and that the share link restores the order.
19. **Medley + vocals** — combine several genres with lyrics and a voice; confirm one vocal register, per-section articulation and no clipping.

## Known limitations

- Melody register can occasionally sit above the pad's top note; this is musical, not a bug.
- Offline rendering blocks only asynchronously; very long tracks (128 bars) can take several seconds and use a lot of memory.
- The service worker caches all JS eagerly; the cache name was bumped to `softwave-shell-v10` and navigation/asset fetches are network-first, so a deploy applies on the next load.
- Formant vocals articulate vowels, not consonants. Diction is approximate, Dutch/English vowel spellings are heuristic, and the result should be treated as a wordless vocal guide rather than a singer.
- Choir mode runs 3–5 vocal voices per note and is the most CPU-heavy option; it has not been stress-tested on low-end devices.
- The melody guide and the vocals lane play the same notes when a voice is enabled. The guide is muted automatically while a voice sings; unmute Melody in the mixer if you want the doubled guide.
- There is no draft manager or rhyme helper; the whole song lives in the settings text field and share link.
- Production / Textures presets are vibe approximations: they do not add real key modulation, stereo-width control, vocal duet/backing modes or per-voice room size.
- No true mobile install prompt fallback beyond a toast.
- Syllable counting is a heuristic; irregular words may be approximate. The live hint is a guide, not a pronunciation dictionary.
- "Original" means algorithmically generated with no corpus, lookup, sampling or network. It is not a legal guarantee against coincidental similarity; users remain responsible for final clearance.
- Long lyrics produce long share URLs; the field is capped at 2000 characters.
- Medley v1 uses one shared anchor progression; per-section progressions with pivot chords are deferred.
- Medley effects (reverb/delay) stay anchor-global, and the motif keeps its contour while later sections re-harmonise it rather than fully re-rhythming it.
- Medley auto-extends the song to fit every genre; it never shortens a user's chosen length.

## Suggested next steps

- Add a waveform/progress overlay or per-lane meters.
- Add a small count-in and a metronome toggle for exporting ideas.
- Allow custom chord progressions or a "seed lock" toggle.
- Add per-section progressions with pivot chords and per-section reverb/delay in a medley v2.
- Add manual syllable/vowel overrides for lyric lines with irregular pronunciation.
- Add a light consonant/noise layer or formant transition if a more speech-like guide is wanted.
- Extend the headless Firefox smoke pass into a repeatable Playwright suite if the environment gains one.
