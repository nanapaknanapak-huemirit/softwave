# 05 — Review

## Automated checks

| Check | Result |
| --- | --- |
| `npm test` | pass (224 tests, including vowel ducking and fast-onset capping, fallback timbre, preview bank loading, full-song expansion/arrangement dynamics, chorus hooks/doubling, stress/decay vocal shaping, master-chain and render finalization helpers, structure tags, genre blend, per-section tempo, the Flip It card/preview, reference-bank, phoneme/articulation, local CHiAKi neural-voice bank, Text blend, vocal style, harmony phrase, Smart Chord/harmony, melody lock/fitting, voice/formant, guide-duck, voice-mix activation, audible-mix repair, sing-my-words, expanded palette, medley, MP3 and spoken-preview helper suites) |
| `npm run check` | pass (23 modules, 112 ids, 9 local references; includes JS syntax, scoped local-fetch policy, neural WAV/manifest/shell validation, reference-manifest and `.mp3`/`.wav` MIME checks) |
| `npm run build` | pass |
| Static server responds | pass (HTTP 200 for `/`, modules and `.mp3` with `audio/mpeg`) |
| Icon generation | pass |
| Headless interaction smoke | pass (14 checks: canvas paint, presets, transport toggles, mute, seek, help dialog, no runtime errors) — predates the categorized palette and lyrics mode |
| Headless layout screenshots | pass (1440, 768 and 390 px; instrumental and lyrics modes; grouped presets, mixer labels, no column gaps) |
| Preset palette coverage | pass (35 presets, four categories, prompt aliases; every preset builds an arrangement) |
| Song text unit coverage | pass (bracket labels, stanza counts, CRLF/BOM handling, opt-in vocals) |
| Vocal tone shaping (v0.20.2) | historical pass (neural phrases were low-passed at 4200/3600 Hz; fallback 8-harmonic pulse with all resonator Q <= 2.4 and 3600/3200 Hz low-pass; vocal status reports active engine) |
| Vocal clarity (v0.20.3) | pass (neural 9.5/8 kHz and fallback 5.6/5.0 kHz low-pass; louder onset/coda consonants; ducked prior vowel under onset pre-roll; onset windows capped to 38% of the syllable gap with a 75 ms floor; 75% default Diction; stronger vocal presence and focus ducking; two new unit tests) |
| Vocal fallback + preview unit coverage (v0.20.1) | pass (fallback lead uses no sawtooth oscillator, dark 20-harmonic pulse rolloff below 7% at the 8th/2nd ratio, gentle low-pass present; Text blend fallback has no sawtooth shimmer; line and voice auditions load the local CHiAKi bank and schedule audible neural buffers) |
| Full-song composition unit coverage (v0.20.0) | pass (64-bar default form, bracket and `Tag:` labels, CRLF/BOM normalization, repeated whole stanzas, tag-only instrumental sections, style/tempo/half-time/double-time hints, 4000-character boundary trimming, deterministic long-input bounds, shared chorus hook cache, section-kind bass/arp/melody/drum rhythm variation, doubled-chorus flags through flatten) |
| Song structure unit coverage | pass (tag separator parsing (`\|` and `:`), section kinds, implicit first section, instrumental tags, per-line bars, per-kind defaults, 128-bar trim, half/double-time and absolute tempo, timing helpers, MIDI tempo changes) |
| Genre blend unit coverage | pass (genre detection, weighted normalization, continuous-field averaging, discrete top-genre fields, deterministic seeded drums, single-genre equivalence, prompt/share round-trip) |
| Song text browser pass | pending (prompt/quick-vibes layout, blend chips, structure strip, tagged playback/seek, per-section tempo badges and overflow warning need a human/headless pass) |
| Structure/blend layout smoke | pass (headless Firefox: prompt-derived Lo-fi 60% / Dreamy 20% / Synthwave 20% chips render; a tagged song shows Intro·4, Verse·4, Chorus·4, Bridge·4·90 BPM and Outro·4 with “5 sections · about 20 bars”, and the hint now agrees on 5 sections) — playback, seek, WAV/MP3 and MIDI still need a listen |
| Voice unit coverage | pass (normalisation, vowel groups, one vowel per syllable, formant tables, deterministic choir plans, vocals/harmony lanes, phrase grouping and MIDI tracks) |
| Neural voice bank unit coverage (v0.19.0) | pass (real manifest and WAV headers/mono/44.1 kHz/ranges, 16×7 vowel and 24-consonant inventories, mapping, plan-to-bank voice selection, nearest recorded pitch, octave folding, `addSample` resampling/fades/bounds, vowel pitch at 44.1 and 48 kHz, phase-continuous loop holds, delayed vibrato, breath, Diction onset preroll/coda, diphthong tail glide, levels/detune/velocity/0.98 peak guard, both shipped voices synthesize finite audible phrases, and `loadNeuralBank` local fetch/dedupe/cache/failure-retry/validation) |
| Neural vocal expression + doubling unit coverage (v0.20.0) | pass (deterministic delayed/detuned second voice with dry alignment, `double:false` opt-out, finite/peak/energy checks; stressed-syllable gain and sustained-note body decay; doubled flags propagate through composer flatten and repeat deterministically) |
| Master chain + render helpers unit coverage (v0.20.0) | pass (`MASTER_CHAIN`/`MASTER_CEILING` constants match the actual 30 Hz high-pass → 2.5:1 glue → soft-clip drive 1.15/2× → 16:1 limiter → 0.94 trim path; cosine fades including short-buffer overlap; peak normalization boost/attenuate/`allowBoost`/silence/already-at-target; non-finite sanitization; `finalizeBuffer` order and defaults; offline render applies master fades and −1 dBFS normalization when left at default) |
| Phoneme/articulation unit coverage | pass (digraphs, clusters, Dutch/English vowel spellings, onset/coda assignment, padding/merging, consonant profiles, Diction propagation and share round-trip) |
| Headless vocal layout | historical pass (Firefox screenshot at 1440 px: lyrics + choir URL, vocal controls, timeline, vocals mixer strip and voice tag render; no audio check; predates the Harmony lane) |
| Always-visible voice controls | pass (headless Chromium: selector visible on first load in Instrumental; Choir switches to Lyrics melody) |
| Guide auto-duck | pass (headless Chromium: typing lyrics adds the Vocals lane and mutes Melody; No vocals restores it; Male ducks again; Instrumental restores it; no console errors) |
| Voice-mix activation | pass (headless Chromium: a persisted muted/soloed/zero-volume Vocals lane is repaired on load; muting Vocals and soloing Melody then choosing a voice un-mutes and restores Vocals, clears both solos and leaves no console errors) |
| Vocal makeup gain | pass (offline render: female peak 0.25/RMS 0.038, male 0.33/0.044, choir 0.26/0.025; full mix peak 0.74) |
| Diction browser pass | pass (headless Chromium, 12/12: slider persists at 0/100%, all voices select, Diction adds high-frequency consonant energy, female/male/choir renders peak at 0.80/0.78/0.79, no console or page errors) |
| Vocal style coverage | pass (unit: preset mapping is deterministic and bounded for all 35 presets; hard/energetic presets raise consonant gain/length and tighten vibrato, slow/spacious presets raise breath/glide/depth; offline Firefox vocals-only render shows higher transient flux for synthwave than lofi/ambient, no non-finite samples, full mix stays under 0 dBFS) |
| Text blend unit coverage | pass (auto-switch with lyrics, manual overrides stick, guide stays audible, quieter-than-lead profile, share round-trip) |
| Text blend browser pass | pass (headless Chromium: chip/select present, lyrics auto-select blend, Vocals lane appears, No vocals and manual blend overrides stick, offline blend RMS 0.108/peak 0.455 vs female 0.155, no clipping) |
| Text blend reconnect (v0.16.6) | unit pass (voiceAuto kill-switch removed; typing words and `voice=none` share links re-engage Text blend; a manual No vocals still mutes until the next lyric edit) — browser re-pass pending |
| Audio unlock + silent-mix repair (v0.16.7) | unit pass (`isAudibleMix`/`ensureAudibleMix` repair a persisted master-0 or all-muted/zero mix on load and share links; `Transport.play` throws `audio-blocked` instead of pretending to play, surfaces a tap/key unlock prompt, and master fades restore the saved level) — browser listen pending |
| Sing my words toggle (v0.16.8) | unit pass (`isSingingWords` derives the on state from Lyrics melody + an audible voice + non-empty text; the toggle switches lyrics+blend on and turns vocals off while keeping the lyric melody) — browser pass pending |
| Sing my words in Play (v0.18.0) | unit pass (`isSingingWords` now requires a lead voice, so both buttons upgrade the automatic Text blend to Soft female instead of switching singing off; the Play-step device-voice overlay and `speakAlong` setting were removed, and the Play shortcut uses the same exported formant vocal as Words) — browser listen pending |
| Measure-aware lyric rhythm (v0.18.1) | unit pass (`buildLyricRhythm` spreads onsets across the full phrase, starts on the downbeat, favours integer beats for stressed syllables, caps holds, leaves a breath and keeps every note inside its line slot; composer test checks bar starts, second-bar use for 3+ syllable 2-bar lines and no overflow into the next line) — browser listen pending |
| Singerly lyric guide (v0.18.2) | unit pass (guide stays in MIDI 55–80 across every preset, follows a multi-directional contour instead of one pitch, sustains syllables to the next onset, and the harmony lane drops to E2 while staying chord/scale-safe; phrase vocals use a glottal source, lift the first formants on high fundamentals and accent notes inside the shared envelope) — browser listen pending |
| Intelligible pronunciation (v0.18.3) | unit pass (16-vowel inventory with diphthong glides across female/male formant tables; lexicon plus rules for silent `e`/`-ed`, digraphs, `qu`, soft `c`/`g`, `-tion` and `-ed`/`-ing`/`-ly`; syllable spellings now reach Flip It and the melody editor; phrase and one-note rendering interpolate the glide; voiced sonorants are pitched formant tones instead of noise; unstressed function words take weak forms; common non-initial-stress words are accented on the right syllable; high-note tuning moves only F1; spoken preview always requests English. Build 3 filters the vowel body through the formants, re-articulates word onsets more than mid-word syllables, strengthens and lengthens consonants, trims pitch vibrato and breath noise, dries the vocal reverb/delay sends, and resolves `-cious`/`-tious`/`-cial`/`-tial`/`-cian`/`-tian`/`-tion`/`-sion`/`-eous`/`-ous` plus irregular spellings like `break`, `heard`, `island`, `listen`, `sword`, `through`, `nature`, `vision` and `question`) — browser listen pending |
| Local CHiAKi voice bank + fallback (v0.19.0) | unit/static pass (bank renders and validates; phrase synthesis, pitch/sample-rate compensation and Diction covered; checker allows only the scoped local fetch). Headless Firefox pass decoded both banks at 44.1 kHz and synthesized a 48 kHz phrase (peak 0.5046, RMS 0.1342). Blocked-bank Firefox pass (all neural requests 503) recorded the manifest error, logged the fallback warning and completed a finite audible 48 kHz vocal-only offline render (14.71 s, peak 0.7043, RMS 0.1571). Real-ear listening pending |
| Vocal visibility + clean master (v0.18.6) | unit pass (Mixer always renders eight lanes; inactive Vocals/Harmony are dimmed and marked off; initial paint no longer reads a null arrangement; missing strips are recreated; Play-step status distinguishes singing/off/empty/muted/0%/solo; lead voice + words repairs Instrumental on load/share; vocal makeup/default lead level raised, harmony lowered, band ducked 2.4 dB under a lead; export at 48 kHz / 256 kbps MP3) — browser listen pending; master-chain wording is historical and superseded by the v0.20.0 `MASTER_CHAIN` test (30 Hz high-pass → 2.5:1 glue → soft-clip drive 1.15/2× → 16:1 limiter → 0.94 trim) |
| Vocal sync + master polish (v0.18.5) | unit pass (onset consonants pre-roll up to 48 ms before the beat while vowels land on the beat; word-boundary dips peak on the beat; phrase vocals use the true scheduled beat time instead of the clamped clock; soft-clip curve is bounded/monotonic; vocal bus adds low-shelf, presence and a 6.8 kHz de-shelf; export at 48 kHz / 256 kbps MP3) — browser listen pending |
| Genre picker + genre melodies (v0.18.4) | unit pass (always-visible Genre dropdown grouped by category; choosing a genre flattens any medley/blend to that single genre, clears melody lock/edits, and seeds the melody RNG with the genre identity, so instrumental and lyrics melodies change per genre and return when re-selected; the 35 cards remain under Browse all genre cards; melody RNG reproducibility covered) — browser pass pending |
| Harmony/phrase unit coverage | pass (harmony mirrors every vocal note, stays in range and diatonic, carries part/line metadata and a lower velocity; vocal/harmony notes group into deterministic phrases with humanisation; flatten and MIDI export carry the phrase fields and Harmony track) |
| Harmony/phrase browser pass | pending (needs a human listen for phrase legato, harmony balance/register and mid-phrase seek) |
| Smart Chord unit coverage | pass (full chord per bar, chord-tone strong beats and phrase endings, edit direction preserved, off = empty lane, conditional MIDI track) |
| Smart Chord browser pass | pass (headless Chromium: toggle defaults on, Chords mixer lane present, toggles off/on with lane staying visible, no console or page errors) |
| Melody lock/fitting unit coverage | pass (lock normalization, compact `fit` round-trip, same/fewer/more syllables, line redistribution, grid overflow, locked composer build, edits and vocals) |
| Flip It unit coverage | pass (cards for every lyric line, placed and overflow lines, playhead-to-line/syllable lookup, preview events filtered to melody/vocals/harmony, unplaced lines return no preview) |
| Flip It reference bank | pass (manifest shape, female/male files present and non-trivial, no `fetch` in the preview player, server serves `.mp3` as `audio/mpeg`) |
| Flip It browser pass | pending (card flipping, syllable highlight/seek, synth audition, reference playback and mobile layout need a human/headless pass) |
| Melody lock browser pass | pass (headless Chromium, 39/39: canonical 10-note lock; pitch edits survive fewer/more words and line redistribution; overflow, Reset/Unlock/New, tempo keeps lock, preset auto-unlocks and a fresh-context `fit` share link restores the lock; no console or page errors) |
| Service-worker v4 | historical pass (headless Firefox: registers, serves edited HTML on reload, offline fallback keeps the shell; stale-profile upgrade pending) |
| Service-worker v8 | historical pass (cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v9 | historical pass (cache name and shell updated; no browser upgrade pass yet) |
| Medley unit coverage | pass (planning, 5/8/15-genre builds, auto-extension, shared key/tempo/progression, tonic resolution, per-genre timbre resolution, state/share round-trip, legacy links) |
| Medley browser pass | pending (toggle, tray reorder, section preview, auto-extension notice and per-section timbre need a human/headless pass) |
| Service-worker v10 | historical pass (cache name and shell updated; no browser upgrade pass yet) |
| MP3 unit coverage | pass (float clipping/conversion, real encoder frame header, mono/stereo frame assembly, progress/flush, `audio/mpeg` blob) |
| MP3 browser pass | pending (export with and without a voice, playable file, duration, progress status and no console errors) |
| Service-worker v11 | historical pass (new MP3 shell entry; no browser upgrade pass yet) |
| Service-worker v12 | historical pass (voice-mix repair; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v13 | historical pass (adds `phonemes.js`; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v14 | historical pass (adds `mp3.js`; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v15 | pass (adds `melody.js`; cache name and shell updated; the headless run blocks service workers, so the stale-profile upgrade path is not exercised) |
| Service-worker v18 | historical pass (adds `flip.js`, `preview.js`, the reference bank and manifest; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v25 | historical pass (audio-unlock + silent-mix repair; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v26 | historical pass (Sing my words toggle; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v27 | historical pass (Speak my words overlay; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v28 | historical pass (structure tags, genre blend and per-section tempo; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v29 | historical pass (single-genre and cleared-blend share links round-trip; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v30 | historical pass (Play-step spoken overlay replaced by the Sing my words shortcut; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v31 | historical pass (measure-aware lyric rhythm; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v32 | historical pass (singerly lyric guide and phrase rendering; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v33 | historical pass (intelligible pronunciation; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v39 | historical pass (adds `neural-voice.js`, the local CHiAKi manifest and both WAVs; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v44 | historical pass (adds `song.js` and the v0.20.0 composer/neural-voice/effects/render changes; cache name and shell updated; no browser upgrade pass yet) |
| Service-worker v45 | historical pass (v0.20.1 softer fallback and preview bank loading) |
| Service-worker v46 | historical pass (v0.20.2 second vocal-timbre pass and engine status) |
| Service-worker v47 | pass (v0.20.3 intelligibility pass; cache name and shell updated; headless runs block service workers, so no browser upgrade pass yet) |

## Human checks

These are not covered by automation. The project owner confirmed the earlier human checks on 2026-12-11; the local CHiAKi bank real-ear listening pass is still pending (headless decode, synthesis and blocked-bank fallback smoke checks pass):

1. **Playback** — press Play in Chrome and Firefox; confirm sound, no clicks at loop boundaries, and that pause/resume keeps position.
2. **Autoplay policy** — press Generate from a fresh page and confirm the track starts (the click is a user gesture).
3. **Seeking** — drag the timeline while playing; the playhead should jump without runaway audio.
4. **Mixer** — mute and solo each lane, including Vocals and Harmony in lyrics mode; exported WAV should match the live mix.
5. **WAV export** — open the file in a DAW or media player; confirm duration, stereo, levels and vocal balance.
6. **MP3 export** — press Download MP3 (or `P`) with and without a voice; confirm the file plays in a normal player, duration matches the WAV, the vocal guide is present when enabled, progress updates, and the offline export still works after one online load.
7. **MIDI export** — open in a DAW; confirm six tracks in instrumental mode (eight with vocals and harmony), that Smart Chord off drops the Chords track, tempo, drums on channel 10, sensible notes, a "Vocal Melody" track, a "Vocals" track on channel 4/program 53 and a "Harmony" track on channel 6/program 53.
8. **Persistence** — change prompt/preset/mix/lyrics/voice, reload, confirm they return.
9. **Share link** — copy the link, open in a new session, confirm the same title, seed, mode, lyrics and voice controls.
10. **Responsive layout** — screenshots pass at 390 px, 768 px and 1440 px; still confirm light/dark mode and real interaction at those widths.
11. **PWA** — install, go offline, reload; the shell should still open, including an MP3 export after one online load.
12. **Accessibility** — keyboard-only pass, focus visibility, dialog focus trap, timer/slider labels, mode-toggle labels.
13. **Preset palette** — every one of the 35 chips selects, regenerates and shows the correct group, including the Production / Textures cards.
14. **Lyrics mode** — toggle the mode, paste a whole song with blank-line sections, confirm the live line/syllable/section hint, phrase placement after the intro, overflow warning when lines do not fit, and a stable fingerprint for the same lyrics and seed.
14a. **Structure tags** — paste a tagged song with `[Verse]`, `[Chorus: pop, synthwave]` and `[Bridge | cinematic, half-time @90]`; confirm the structure strip matches, no hidden intro/outro appears, tags are never sung, tag-only sections are instrumental, and the length select shows Auto.
15. **Local voice bank + fallback** — from a fresh load confirm the default is **No vocals**; pick Soft female, Male and Choir and confirm the app switches to Lyrics melody; move vibrato, breath, choir size and **Diction** from 0% to 100%; confirm the Vocals and Harmony lanes appear, the melody guide is muted automatically and returns with **No vocals**, and the vocal/harmony blend is audible without clipping. Mute Harmony and confirm only the lead voice remains. Confirm the bank's local manifest/WAV requests load before singing, consonant Diction is audible, sustained notes stay in tune at both live/export rates, and voice share links still use the same IDs. Then block `assets/audio/neural/*` in the network panel and confirm the formant fallback still sings the same notes.
16. **Originality notice** — confirm the lyrics note is visible and the network panel shows no external requests during generation, vocal playback or export. Only same-origin local bank manifest/WAV requests may appear, plus the local reference MP3 when auditioned; the vendored encoder is also local.
17. **Song text edge cases** — paste malformed or unknown tags such as `[Chorus 2]`, `[Verse: unknown]` and `[Bridge @500]`; confirm unknown names stay neutral, tempos clamp to 40–200, and long songs show the per-section overflow warning.
18. **Character cap** — type or paste beyond 4000 characters and confirm the counter warns and the field stays capped.
19. **Genre blend** — type several moods, confirm the blend chips appear with plausible weights, remove a chip, confirm the mix changes, pick a Quick vibes card and confirm it replaces the blend, and confirm the share link restores the weighted blend. Confirm legacy `medley=` links still play.
20. **Blend + vocals + tempo** — combine several genres with tagged lyrics and a voice; confirm one vocal register, per-section articulation, the half-time bridge holds each note longer, seek/time display follow the tempo map, and WAV/MP3/MIDI durations and tempo changes agree.
21. **Smart Chord** — toggle it off and on; confirm the Chords lane empties and refills, the mixer strip stays visible, strong melody beats stay chord tones, and an up/down melody edit moves rather than snapping back.
22. **Text blend** — from a fresh load type lyrics and confirm Text blend is selected automatically and audible under the music with Melody still unmuted; choose No vocals and confirm the layer stops, then edit the words and confirm Text blend re-engages; choose Text blend manually and confirm it stays chosen.
23. **Match words to melody** — shape a melody, lock it, then change the words; confirm the tune stays put, fewer syllables merge notes, extra syllables split notes, pitch edits survive, Reset clears edits, Unlock returns to generated melodies, and the share link restores the lock.
24. **Flip It** — generate lyrics, open Step 4, flip cards, confirm syllable highlighting follows playback, tapping a syllable/line seeks correctly, Hear line/Hear synth use the current synth voice, and Reference sample plays the labeled local clip without entering the mix or export. Check 390, 768 and 1440 px, keyboard operation and reduced motion.
25. **Spoken preview** — in Words press **Hear words (spoken)** and on a Flip It card press **Say words**; confirm the device voice reads the words, playback pauses, bracket labels are not spoken, the buttons disable when the browser has no speech voice, and nothing changes in the WAV/MP3/MIDI output. Voice and rate come from the OS, so wording quality varies by platform.
26. **Sing my words in Play** — on the Play step with lyrics, press **Sing my words**; confirm it upgrades the automatic Text blend to Soft female (a lead voice), starts singing in place without losing the playhead, and stays in sync with the Words-step toggle. Turn it off and confirm the lyric melody remains but the vocal and exported vocal tracks disappear. Confirm the spoken previews still work separately.

## Known limitations

- Melody register can occasionally sit above the pad's top note; this is musical, not a bug.
- Offline rendering blocks only asynchronously; very long tracks (128 bars) can take several seconds and use a lot of memory.
- The service worker caches all JS eagerly; the cache name was bumped to `softwave-shell-v47` and navigation/asset fetches are network-first, so a deploy applies on the next load. An already-open tab can still run the old app until it reloads or the new worker takes control. The vendored MP3 encoder adds ~260 KB to the shell cache, plus the reference bank and the local CHiAKi voice bank (~7.1 MB of WAVs).
- Flip It reference clips are static MP3s generated with Edge TTS; rebuilding them needs `edge-tts` and a network connection. They are comparison aids only and never enter the composition, playback or exports. Choir/blend references are Web Audio approximations of the female clip, not separate neural voices.
- MP3 encoding runs in the main thread in 1152-sample blocks with periodic yields; a 128-bar track can take several seconds and shows progress while it works.
- MP3 is fixed at 256 kbps stereo at 48 kHz and adds the usual ~25 ms encoder delay; there is no bitrate selector yet.
- MP3 export depends on the vendored LGPL-3.0 lamejs build. It is separate and replaceable; see `THIRD_PARTY.md`.
- The local CHiAKi bank is a compact concatenative sample singer, not runtime text-to-speech, general TTS or voice cloning. It picks nearest recorded vowel pitches (resampling at most ±2 semitones), folds notes by octaves, uses sampled consonants for Diction, and relies on heuristic syllable/vowel/phoneme timing; coarticulation, stress, irregular spellings and Dutch letter-to-sound remain approximate, so human listening is still needed to judge a real line. It does not model a runtime neural network: the DiffSinger samples are rendered offline at build time and shipped as two local WAVs. If loading or decoding fails, the older formant-synthesis path takes over; that fallback still uses the 16-symbol inventory, diphthong glides, common-word lexicon, voiced sonorants, weak forms and high-note F1 tuning, with approximate consonant bursts and formant transitions.
- The spoken preview uses the browser's `speechSynthesis` and therefore the operating system's voices. It reads the words instead of singing them, its voice/rate cannot be tuned beyond the app defaults, it is unavailable in browsers without a speech voice, and it is never captured into the WAV, MP3 or MIDI exports. There is no live device-voice overlay; use the exported **Sing my words** local-bank vocal (or formant fallback) for the song or the spoken previews to check the text.
- Choir mode runs 3–5 vocal voices per note and is the most CPU-heavy option; it has not been stress-tested on low-end devices.
- The melody guide and the vocals lane play the same notes when a voice is enabled; the harmony lane doubles them a diatonic third/sixth below. Lead voices mute the guide automatically; Text blend leaves it audible. Unmute Melody in the mixer if you want the doubled guide with a lead voice.
- Typing lyrics always re-engages Text blend, so a manual **No vocals** choice lasts only until the words are edited again; a share link that carries `voice=none` also blends on load. This is deliberate: typed text is never left silent.
- Smart Chord v1 treats the shared preset progression as harmonic authority and does not support custom progressions or per-bar chord overrides. Weak beats stay scale-safe rather than being forced to passing chord tones.
- A locked melody keeps absolute pitches and phrase timing. Changing key, scale, preset, medley or length unlocks it instead of transposing it; locked word fitting bottoms out at the 16th-note grid and reports overflow for very dense lyrics.
- There is no draft manager or rhyme helper; the whole song lives in the settings text field and share link.
- Production / Textures presets are vibe approximations: they do not add real key modulation, stereo-width control, vocal duet/backing modes or per-voice room size.
- No true mobile install prompt fallback beyond a toast.
- Syllable counting is a heuristic; irregular words may be approximate. The live hint is a guide, not a pronunciation dictionary.
- "Original" means algorithmically generated with no melody corpus, lookup, melody sampling or runtime model call. The singing voice uses a licensed static CHiAKi phonetic sample bank (a local asset), and the optional Flip It reference bank is separate static audio. It is not a legal guarantee against coincidental similarity; users remain responsible for final clearance.
- Long lyrics produce long share URLs; the field is capped at 4000 characters.
- Medley v1 uses one shared anchor progression; per-section progressions with pivot chords are deferred.
- Medley effects (reverb/delay) stay anchor-global, and the motif keeps its contour while later sections re-harmonise it rather than fully re-rhythming it.
- Medley auto-extends the song to fit every genre; it never shortens a user's chosen length.

## Suggested next steps

- Add a waveform/progress overlay or per-lane meters.
- Add a small count-in and a metronome toggle for exporting ideas.
- Allow custom chord progressions, per-section harmony or a "seed lock" toggle.
- Add a Smart Chord intensity control (block stabs vs sparse hits) and optional chord-tone passing notes on weak beats.
- Add per-section progressions with pivot chords and per-section reverb/delay in a medley v2.
- Add an MP3 bitrate/quality selector and optional vocals-only stem export.
- Add manual syllable/vowel overrides for lyric lines with irregular pronunciation.
- Add a real-ear listening pass for the CHiAKi bank (female/male/choir/Text blend, 44.1/48 kHz pitch, fallback when blocked) and refine bank consonant timing/coarticulation.
- Add more reference voices or phrase lengths to Flip It, and consider a build-time flag that omits the reference bank for a fully silent-appendix build.
- Extend the headless Firefox smoke pass into a repeatable Playwright suite if the environment gains one.
