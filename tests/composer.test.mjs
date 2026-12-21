import test from "node:test";
import assert from "node:assert/strict";

import {
  PART_ORDER,
  activeParts,
  applyMelodyEdits,
  buildArrangement,
  countNotes,
  flatten,
  hasLeadVocal,
  inactiveMixParts,
  mixerParts,
  normalizeBars,
  planSections
} from "../assets/js/composer.js";
import { PRESETS } from "../assets/js/presets.js";
import { chordPitchClasses } from "../assets/js/theory.js";
import { melodyLockFromNotes } from "../assets/js/melody.js";
import { arrangementOptions, decodeHash, normalizeSettings } from "../assets/js/state.js";

const OPTIONS = {
  seed: "rainy study",
  prompt: "rainy study",
  presetId: "lofi",
  key: 4,
  bars: 16,
  tempo: 90,
  variation: 0
};

test("normalizeBars rounds to fours and clamps", () => {
  assert.equal(normalizeBars(3), 8);
  assert.equal(normalizeBars(8), 8);
  assert.equal(normalizeBars(10), 12);
  assert.equal(normalizeBars(33), 32);
  assert.equal(normalizeBars(200), 128);
  assert.equal(normalizeBars("nope"), 32);
});

test("planSections sums to the requested bars", () => {
  for (const bars of [8, 12, 16, 24, 32, 48, 64, 128]) {
    const sections = planSections(bars);
    assert.equal(sections.reduce((sum, section) => sum + section.bars, 0), bars);
    assert.ok(sections.every((section) => section.bars > 0));
  }
  const large = planSections(32);
  assert.equal(large[0].name, "Intro");
  assert.equal(large[large.length - 1].name, "Outro");
});

test("buildArrangement is deterministic for the same seed", () => {
  const a = buildArrangement(OPTIONS);
  const b = buildArrangement(OPTIONS);
  assert.equal(a.title, "Rainy Study");
  assert.equal(a.totalBeats, 64);
  assert.equal(a.bars, 16);
  assert.equal(a.tempo, 90);
  assert.equal(a.keyName, "E");
  assert.equal(a.scaleName, "Dorian");
  assert.deepEqual(a.parts, b.parts);
  assert.deepEqual(a.sections, b.sections);

  const other = buildArrangement({ ...OPTIONS, variation: 1 });
  assert.notDeepEqual(a.parts, other.parts);
});

test("instrumental melodies follow the selected genre and reproduce on return", () => {
  const shared = { ...OPTIONS, bars: 16 };
  const lofi = buildArrangement({ ...shared, presetId: "lofi" });
  const triphop = buildArrangement({ ...shared, presetId: "triphop" });
  const again = buildArrangement({ ...shared, presetId: "lofi" });
  assert.notDeepEqual(lofi.parts.melody, triphop.parts.melody);
  assert.deepEqual(lofi.parts.melody, again.parts.melody);
});

test("lyrics melodies change with the selected genre", () => {
  const shared = {
    ...OPTIONS,
    bars: 16,
    mode: "lyrics",
    lyrics: "one two three\nfour five six"
  };
  const lofi = buildArrangement({ ...shared, presetId: "lofi" });
  const triphop = buildArrangement({ ...shared, presetId: "triphop" });
  assert.notDeepEqual(lofi.parts.melody, triphop.parts.melody);
});

test("every instrumental lane is populated for a 16-bar lo-fi sketch", () => {
  const arrangement = buildArrangement(OPTIONS);
  for (const part of PART_ORDER) {
    if (part === "vocals" || part === "harmony") {
      assert.equal(arrangement.parts[part].length, 0, `${part} stays empty without lyrics`);
      continue;
    }
    assert.ok(arrangement.parts[part].length > 0, `${part} should have notes`);
  }
  assert.deepEqual(arrangement.vocalPhrases, {});
  assert.deepEqual(activeParts(arrangement), [
    "pad",
    "chords",
    "bass",
    "arp",
    "melody",
    "drums"
  ]);
  assert.ok(countNotes(arrangement) > 100);
});

test("the mixer always exposes vocal lanes and marks silent ones", () => {
  assert.deepEqual(mixerParts(), PART_ORDER);

  const instrumental = buildArrangement(OPTIONS);
  assert.deepEqual(inactiveMixParts(instrumental), ["vocals", "harmony"]);
  assert.equal(hasLeadVocal(instrumental), false);

  const sung = buildArrangement({
    ...OPTIONS,
    mode: "lyrics",
    lyrics: "one two three\nfour five six",
    voice: "male"
  });
  assert.deepEqual(inactiveMixParts(sung), []);
  assert.equal(hasLeadVocal(sung), true);

  const silent = buildArrangement({
    ...OPTIONS,
    mode: "lyrics",
    lyrics: "one two three",
    voice: "none"
  });
  assert.deepEqual(inactiveMixParts(silent), ["vocals", "harmony"]);
  assert.equal(hasLeadVocal(silent), false);
});

test("notes sit inside the arrangement and flatten sorts them", () => {
  const arrangement = buildArrangement(OPTIONS);
  const total = arrangement.totalBeats;
  for (const part of PART_ORDER) {
    for (const note of arrangement.parts[part]) {
      assert.ok(note.beat >= 0, `${part} beat is not negative`);
      assert.ok(note.beat < total, `${part} beat is inside the loop`);
      if (part !== "drums") {
        assert.ok(Number.isFinite(note.midi));
        assert.ok(note.midi > 0 && note.midi < 128);
        assert.ok(note.dur > 0);
      }
      assert.ok(note.velocity > 0 && note.velocity <= 1);
    }
  }

  const events = flatten(arrangement);
  assert.equal(events.length, countNotes(arrangement));
  for (let i = 1; i < events.length; i += 1) {
    assert.ok(events[i].beat >= events[i - 1].beat);
  }
});

test("lyrics mode writes an original, deterministic guide melody", () => {
  const lyrics = "one two three\nfour five six\nseven eight\nnine ten";
  const options = {
    ...OPTIONS,
    bars: 16,
    mode: "lyrics",
    lyrics,
    voice: "female"
  };
  const quiet = buildArrangement({ ...options, voice: "none" });
  assert.equal(quiet.voice.voice, "none");
  assert.equal(quiet.parts.vocals.length, 0);
  assert.equal(quiet.parts.harmony.length, 0);

  const a = buildArrangement(options);
  const b = buildArrangement(options);
  assert.equal(a.mode, "lyrics");
  assert.equal(a.melodyOriginal, true);
  assert.ok(activeParts(a).includes("vocals"));
  assert.ok(activeParts(a).includes("harmony"));
  assert.ok(a.lyricsMeta);
  assert.equal(a.lyricsMeta.lineCount, 4);
  assert.equal(a.lyricsMeta.placedLines, 4);
  assert.equal(a.lyricsMeta.overflowLines, 0);
  assert.equal(a.lyricsMeta.barsPerLine, 2);
  assert.match(a.lyricsMeta.fingerprint, /^[0-9a-f]{8}$/);
  assert.equal(a.lyricsMeta.lines.length, 4);
  assert.deepEqual(
    a.lyricsMeta.lines.map((line) => ({ index: line.index, text: line.text, stanza: line.stanza })),
    [
      { index: 0, text: "one two three", stanza: 0 },
      { index: 1, text: "four five six", stanza: 0 },
      { index: 2, text: "seven eight", stanza: 0 },
      { index: 3, text: "nine ten", stanza: 0 }
    ]
  );
  for (const note of a.parts.melody) {
    assert.ok(Number.isInteger(note.lineIndex));
    assert.ok(note.lineIndex >= 0 && note.lineIndex < a.lyricsMeta.lines.length);
  }
  assert.deepEqual(a.parts.melody, b.parts.melody);

  for (const note of a.parts.melody) {
    assert.ok(note.beat >= 16, "lyrics start after the intro");
    assert.ok(note.beat < 48, "lyrics finish before the outro");
    assert.ok(note.dur > 0);
    assert.ok(note.midi >= 55 && note.midi <= 80, "lyric guide stays in the vocal register");
    assert.ok(note.vowel);
    assert.ok(note.syllable);
  }
  assert.equal(a.voice.voice, "female");
  assert.equal(a.voice.diction, 0.6);
  assert.equal(a.parts.vocals.length, a.parts.melody.length);
  assert.equal(a.parts.harmony.length, a.parts.vocals.length);
  for (const note of a.parts.vocals) {
    assert.equal(note.part, "vocals");
    assert.ok(note.vowel);
    assert.ok(note.syllable);
    assert.ok(Array.isArray(note.onset));
    assert.ok(Array.isArray(note.coda));
    assert.ok(note.vocalDur >= 0.15);
    assert.equal(note.dur, note.vocalDur);
    assert.equal(typeof note.wordStart, "boolean");
    assert.equal(typeof note.wordEnd, "boolean");
  }
  for (let index = 0; index < a.parts.harmony.length; index += 1) {
    const harmony = a.parts.harmony[index];
    const vocal = a.parts.vocals[index];
    assert.equal(harmony.part, "harmony");
    assert.equal(harmony.beat, vocal.beat);
    assert.equal(harmony.dur, vocal.dur);
    assert.equal(harmony.vowel, vocal.vowel);
    assert.equal(harmony.lineIndex, vocal.lineIndex);
    assert.ok(harmony.velocity <= vocal.velocity);
    assert.ok(harmony.midi >= 40 && harmony.midi <= 76);
    assert.ok(Math.abs(harmony.midi - vocal.midi) > 0);
    assert.ok(Math.abs(harmony.midi - vocal.midi) <= 12);
  }

  const phrases = Object.values(a.vocalPhrases);
  assert.ok(phrases.length > 0);
  assert.ok(phrases.some((phrase) => phrase.part === "vocals"));
  assert.ok(phrases.some((phrase) => phrase.part === "harmony"));
  assert.ok(phrases.filter((phrase) => phrase.part === "vocals").length > 1);
  for (const phrase of phrases) {
    assert.ok(phrase.notes.length > 0);
    for (let index = 0; index < phrase.notes.length; index += 1) {
      const note = phrase.notes[index];
      assert.equal(note.phraseId, phrase.id);
      assert.equal(note.phraseIndex, index);
      assert.equal(note.lineIndex, phrase.lineIndex);
      assert.ok(Math.abs(note.humanizeMs) <= 8);
      assert.ok(Math.abs(note.driftCents) <= 5);
      if (index > 0) {
        const previous = phrase.notes[index - 1];
        assert.ok(note.beat - (previous.beat + previous.dur) <= 0.35);
      }
    }
  }
  const vocalEvents = flatten(a).filter((event) => event.part === "vocals");
  assert.ok(vocalEvents.length > 0);
  assert.ok(vocalEvents.some((event) => (event.onset || []).length > 0));
  assert.ok(vocalEvents.some((event) => (event.coda || []).length > 0));
  assert.equal(vocalEvents[0].prevMidi, null);
  assert.equal(vocalEvents[0].legato, false);
  assert.ok(vocalEvents.slice(1).every((event) => Number.isFinite(event.prevMidi)));
  assert.ok(vocalEvents.slice(1).every((event) => event.prevVowel));
  assert.ok(vocalEvents.every((event) => Math.abs(event.humanizeMs) <= 8));
  assert.ok(vocalEvents.every((event) => Math.abs(event.driftCents) <= 5));
  assert.ok(vocalEvents.every((event) => event.phraseId));
  assert.ok(vocalEvents.every((event) => Number.isInteger(event.phraseIndex)));
  assert.ok(a.parts.vocals.some((note) => note.wordStart === true));
  assert.ok(a.parts.vocals.some((note) => note.wordStart === false));
  assert.ok(vocalEvents.some((event) => event.wordStart === true));
  assert.ok(vocalEvents.some((event) => event.legato));
  for (const entry of vocalEvents.filter((event) => event.legato)) {
    assert.ok(entry.gapBeats <= 0.35);
  }
  assert.deepEqual(flatten(a).filter((event) => event.part === "vocals"), vocalEvents);

  const male = buildArrangement({
    ...options,
    voice: "male",
    voiceVibrato: 1.4,
    voiceDiction: -1,
    choirSize: 9
  });
  assert.equal(male.voice.voice, "male");
  assert.equal(male.voice.vibrato, 1);
  assert.equal(male.voice.diction, 0);
  assert.equal(male.voice.choirSize, 5);
  assert.equal(male.parts.vocals.length, male.parts.melody.length);
  assert.equal(male.parts.harmony.length, male.parts.vocals.length);

  const silent = buildArrangement({ ...options, voice: "none" });
  assert.equal(silent.parts.vocals.length, 0);
  assert.equal(silent.parts.harmony.length, 0);

  const other = buildArrangement({ ...options, lyrics: "nine ten\neleven twelve" });
  assert.notDeepEqual(a.parts.melody, other.parts.melody);

  const shared = { ...OPTIONS, bars: 16, mode: "lyrics", lyrics, scale: "minor" };
  const synthwave = buildArrangement({ ...shared, presetId: "synthwave" });
  const triphop = buildArrangement({ ...shared, presetId: "triphop" });
  assert.notEqual(synthwave.lyricsMeta.fingerprint, triphop.lyricsMeta.fingerprint);
});

test("the shared lyrics song keeps the chorus label out of the melody and aligns vocals", () => {
  const hash =
    "#prompt=Chorus%29%0AOh%2C+the+maps+remain+true%2C%0AHidden+deep+in+waters+blue.%0AWere+they+myths+or+lore%3F%0AEchoes+call+forevermore.&seed=&mode=lyrics&lyrics=Ancient+maps+in+hands+old%2C%0ATales+of+lands+untold.%0AGolden+lines+on+pages+worn%2C%0ASecrets+lost+but+never+torn.%0A%0AChorus%29%0AOh%2C+the+maps+remain+true%2C%0AHidden+deep+in+waters+blue.%0AWere+they+myths+or+lore%3F%0AEchoes+call+forevermore.&preset=edmambient&blend=edmambient%7E1&key=9&scale=auto&tempo=118&bars=32&variation=64&chords=0&voice=female&vibrato=0.32&breath=0.41&diction=0.99&choir=4";
  const arrangement = buildArrangement(arrangementOptions(normalizeSettings(decodeHash(hash))));
  assert.equal(arrangement.mode, "lyrics");
  assert.equal(arrangement.bars, 32);
  assert.equal(arrangement.lyricsMeta.lineCount, 8);
  assert.equal(arrangement.lyricsMeta.syllableCount, 50);
  assert.equal(arrangement.lyricsMeta.stanzaCount, 2);
  assert.equal(arrangement.lyricsMeta.placedLines, 8);
  assert.equal(arrangement.lyricsMeta.overflowLines, 0);
  assert.equal(arrangement.parts.melody.length, 50);
  assert.equal(arrangement.parts.vocals.length, 50);
  assert.equal(arrangement.parts.harmony.length, 50);
  assert.ok(arrangement.lyricsMeta.lines.every((line) => !/chorus/i.test(line.text)));
  assert.equal(arrangement.parts.vocals[0].beat, 16);
  assert.ok(arrangement.parts.vocals.at(-1).beat < 80);
  for (let index = 0; index < arrangement.parts.melody.length; index += 1) {
    const melody = arrangement.parts.melody[index];
    const vocal = arrangement.parts.vocals[index];
    const harmony = arrangement.parts.harmony[index];
    assert.equal(vocal.beat, melody.beat);
    assert.equal(vocal.midi, melody.midi);
    assert.equal(vocal.syllable, melody.syllable);
    assert.equal(vocal.lineIndex, melody.lineIndex);
    assert.equal(vocal.humanizeMs, 0);
    assert.equal(harmony.beat, melody.beat);
    assert.equal(harmony.syllable, melody.syllable);
    assert.equal(harmony.lineIndex, melody.lineIndex);
    assert.equal(harmony.humanizeMs, 0);
  }
});

test("lyrics guide stays inside each line's measure phrase", () => {
  const lyrics = "one two three\nfour five six\nseven eight\nnine ten";
  const arrangement = buildArrangement({
    ...OPTIONS,
    bars: 16,
    mode: "lyrics",
    lyrics,
    voice: "female"
  });
  const phraseBeats = arrangement.lyricsMeta.barsPerLine * 4;
  const byLine = new Map();
  for (const note of arrangement.parts.melody) {
    if (!byLine.has(note.lineIndex)) byLine.set(note.lineIndex, []);
    byLine.get(note.lineIndex).push(note);
  }
  const starts = [];
  for (let lineIndex = 0; lineIndex < arrangement.lyricsMeta.placedLines; lineIndex += 1) {
    const notes = byLine.get(lineIndex);
    assert.ok(notes?.length, `line ${lineIndex} has notes`);
    const start = Math.min(...notes.map((note) => note.beat));
    starts.push(start);
    assert.equal(start % 4, 0, `line ${lineIndex} starts on a bar`);
    if (lineIndex > 0) assert.equal(start - starts[lineIndex - 1], phraseBeats);
    for (const note of notes) {
      assert.ok(note.beat >= start && note.beat < start + phraseBeats);
      assert.ok(note.beat + note.dur <= start + phraseBeats);
    }
    const end = Math.max(...notes.map((note) => note.beat + note.dur));
    assert.ok(end <= start + phraseBeats - 0.2, `line ${lineIndex} leaves a breath`);
    if (arrangement.lyricsMeta.lines[lineIndex].syllables >= 3) {
      assert.ok(notes.some((note) => note.beat >= start + 4), `line ${lineIndex} uses its second bar`);
    }
  }
});

test("lyrics stay in register and phrase legato across presets", () => {
  const lyrics = "one two three\nfour five six\nseven eight\nnine ten";
  for (const preset of Object.values(PRESETS)) {
    const arrangement = buildArrangement({
      ...OPTIONS,
      presetId: preset.id,
      bars: 16,
      mode: "lyrics",
      lyrics,
      voice: "female"
    });
    const byLine = new Map();
    for (const note of arrangement.parts.melody) {
      assert.ok(note.midi >= 55 && note.midi <= 80, `${preset.id} register`);
      if (!byLine.has(note.lineIndex)) byLine.set(note.lineIndex, []);
      byLine.get(note.lineIndex).push(note);
    }
    for (const [lineIndex, notes] of byLine) {
      for (let index = 1; index < notes.length; index += 1) {
        assert.notEqual(
          notes[index].midi,
          notes[index - 1].midi,
          `${preset.id} line ${lineIndex} repeats a pitch`
        );
      }
    }
    for (let index = 1; index < arrangement.parts.vocals.length; index += 1) {
      const note = arrangement.parts.vocals[index];
      const previous = arrangement.parts.vocals[index - 1];
      if (note.lineIndex !== previous.lineIndex) continue;
      assert.ok(note.beat - (previous.beat + previous.dur) <= 0.35, `${preset.id} legato`);
    }
  }
});

test("lyric guide follows a rising/falling contour instead of one pitch", () => {
  const lyrics = "hold the line and let it rise\nlet it rise into the sky";
  for (const preset of Object.values(PRESETS)) {
    const arrangement = buildArrangement({
      ...OPTIONS,
      presetId: preset.id,
      bars: 16,
      mode: "lyrics",
      lyrics,
      voice: "female"
    });
    const byLine = new Map();
    for (const note of arrangement.parts.melody) {
      if (!byLine.has(note.lineIndex)) byLine.set(note.lineIndex, []);
      byLine.get(note.lineIndex).push(note.midi);
    }
    for (const [lineIndex, pitches] of byLine) {
      assert.ok(pitches.length >= 4, `${preset.id} line ${lineIndex} has enough notes`);
      const span = Math.max(...pitches) - Math.min(...pitches);
      assert.ok(span >= 2, `${preset.id} line ${lineIndex} spans a contour`);
      const directions = [];
      for (let index = 1; index < pitches.length; index += 1) {
        if (pitches[index] === pitches[index - 1]) continue;
        directions.push(Math.sign(pitches[index] - pitches[index - 1]));
      }
      const turns = directions.some(
        (direction, index) => index > 0 && direction !== directions[index - 1]
      );
      assert.ok(turns, `${preset.id} line ${lineIndex} changes direction`);
    }
  }
});

test("lyrics mode reports lines that do not fit", () => {
  const lyrics = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`).join("\n");
  const arrangement = buildArrangement({
    ...OPTIONS,
    bars: 16,
    mode: "lyrics",
    lyrics
  });
  assert.equal(arrangement.lyricsMeta.barsPerLine, 1);
  assert.equal(arrangement.lyricsMeta.placedLines, 8);
  assert.equal(arrangement.lyricsMeta.overflowLines, 12);
});

test("empty lyrics fall back to the instrumental melody", () => {
  const arrangement = buildArrangement({
    ...OPTIONS,
    mode: "lyrics",
    lyrics: "   "
  });
  assert.equal(arrangement.mode, "instrumental");
  assert.equal(arrangement.lyricsMeta, null);
  assert.equal(arrangement.melodyOriginal, false);
});

test("preset and key overrides are respected", () => {
  const arrangement = buildArrangement({
    ...OPTIONS,
    presetId: "synthwave",
    scale: "minor",
    key: 9,
    tempo: 140
  });
  assert.equal(arrangement.presetId, "synthwave");
  assert.equal(arrangement.scale, "minor");
  assert.equal(arrangement.keyName, "A");
  assert.equal(arrangement.tempo, 140);
  assert.ok(arrangement.parts.arp.length > arrangement.parts.melody.length);
});

test("applyMelodyEdits moves notes by scale steps inside the range", () => {
  const notes = [
    { part: "melody", midi: 60, mel: 1 },
    { part: "melody", midi: 64, mel: 2 }
  ];
  const up = applyMelodyEdits(notes, [1, -1], 60, "major", 55, 88);
  assert.equal(up[0].midi, 62);
  assert.equal(up[1].midi, 62);
  assert.equal(up[0].mel, 1);

  const clamped = applyMelodyEdits([{ midi: 60 }], [99], 60, "major", 55, 88);
  assert.ok(clamped[0].midi >= 55 && clamped[0].midi <= 88);

  assert.deepEqual(applyMelodyEdits(notes, [], 60, "major"), notes);
  assert.deepEqual(applyMelodyEdits([], [1], 60, "major"), []);
  assert.equal(applyMelodyEdits(notes, [0, 0], 60, "major")[0].midi, 60);
});

test("melody edits apply to a lyrics arrangement and mirror to vocals", () => {
  const options = {
    ...OPTIONS,
    bars: 16,
    mode: "lyrics",
    lyrics: "one two three\nfour five six",
    voice: "female"
  };
  const base = buildArrangement(options);
  assert.ok(base.parts.melody.length > 0);
  assert.equal(base.lyricsMeta.edited, undefined);

  const edits = [];
  edits[0] = 1;
  const edited = buildArrangement({ ...options, melodyEdits: edits });
  assert.notDeepEqual(edited.parts.melody, base.parts.melody);
  assert.equal(edited.lyricsMeta.edited, true);
  assert.notEqual(edited.lyricsMeta.fingerprint, base.lyricsMeta.fingerprint);
  assert.deepEqual(
    edited.parts.vocals.map((note) => note.midi),
    edited.parts.melody.map((note) => note.midi)
  );

  const untouched = buildArrangement({ ...options, melodyEdits: [0] });
  assert.deepEqual(untouched.parts.melody, base.parts.melody);
});
test("Smart Chord fills full, scale-appropriate chords for every bar", () => {
  const arrangement = buildArrangement(OPTIONS);
  assert.equal(arrangement.smartChord, true);
  assert.ok(arrangement.parts.chords.length > 0);
  const progression = PRESETS[arrangement.presetId].progression;
  const byBeat = new Map();
  for (const note of arrangement.parts.chords) {
    assert.equal(note.part, "chords");
    const bar = Math.floor(note.beat / 4);
    const classes = chordPitchClasses(
      arrangement.key,
      arrangement.scale,
      progression[bar % progression.length],
      4
    );
    assert.ok(
      classes.has(((note.midi % 12) + 12) % 12),
      `chord note at beat ${note.beat} should belong to the bar chord`
    );
    if (!byBeat.has(note.beat)) byBeat.set(note.beat, new Set());
    byBeat.get(note.beat).add(((note.midi % 12) + 12) % 12);
  }
  for (const classes of byBeat.values()) {
    assert.ok(classes.size >= 3, "each chord hit is a full chord");
  }

  const off = buildArrangement({ ...OPTIONS, smartChord: false });
  assert.equal(off.smartChord, false);
  assert.equal(off.parts.chords.length, 0);
});

test("Smart Chord keeps strong melody beats and manual edits in harmony", () => {
  const arrangement = buildArrangement(OPTIONS);
  const progression = PRESETS[arrangement.presetId].progression;
  const check = (notes, label) => {
    for (const note of notes) {
      if (note.beat % 2 !== 0) continue;
      const bar = Math.floor(note.beat / 4);
      const classes = chordPitchClasses(
        arrangement.key,
        arrangement.scale,
        progression[bar % progression.length],
        4
      );
      assert.ok(
        classes.has(((note.midi % 12) + 12) % 12),
        `${label} note at beat ${note.beat} should be a chord tone`
      );
    }
  };
  check(arrangement.parts.melody, "generated");

  const lyrics = "one two three\nfour five six\nseven eight\nnine ten";
  const lyricOptions = { ...OPTIONS, mode: "lyrics", lyrics, voice: "female" };
  const base = buildArrangement(lyricOptions);
  const edits = [];
  edits[0] = 1;
  edits[1] = -1;
  const edited = buildArrangement({ ...lyricOptions, melodyEdits: edits });
  assert.notDeepEqual(edited.parts.melody, base.parts.melody);
  check(edited.parts.melody, "edited");
  assert.deepEqual(
    edited.parts.vocals.map((note) => note.midi),
    edited.parts.melody.map((note) => note.midi)
  );
});

test("locked lyrics melody keeps its notes while new words are fitted", () => {
  const sourceOptions = {
    ...OPTIONS,
    bars: 16,
    mode: "lyrics",
    lyrics: "Automatic Lien as a Remedy",
    voice: "female"
  };
  const source = buildArrangement(sourceOptions);
  assert.ok(source.parts.melody.length > 0);
  const lock = melodyLockFromNotes(source.parts.melody, {
    barsPerLine: source.lyricsMeta.barsPerLine,
    capacity: source.lyricsMeta.capacity,
    context: {
      key: source.key,
      scale: source.scale,
      presetId: source.presetId,
      medley: source.medley,
      bars: source.bars
    }
  });
  assert.ok(lock);

  const same = buildArrangement({ ...sourceOptions, melodyLock: lock });
  assert.equal(same.melodyLocked, true);
  assert.equal(same.lyricsMeta.locked, true);
  assert.equal(same.lyricsMeta.lines.length, 1);
  assert.equal(same.lyricsMeta.lines[0].text, "Automatic Lien as a Remedy");
  assert.equal(same.parts.melody.length, source.parts.melody.length);
  assert.deepEqual(
    same.parts.melody.map((note) => note.midi),
    source.parts.melody.map((note) => note.midi)
  );

  const changed = buildArrangement({
    ...sourceOptions,
    lyrics: "Lien as a Remedy",
    melodyLock: lock
  });
  assert.equal(changed.melodyLocked, true);
  assert.equal(changed.lyricsMeta.syllableCount, 6);
  assert.equal(changed.lyricsMeta.lines[0].text, "Lien as a Remedy");
  assert.equal(changed.parts.melody.length, 6);
  assert.equal(changed.lyricsMeta.overflowSyllables, 0);
  assert.deepEqual(
    changed.parts.vocals.map((note) => note.midi),
    changed.parts.melody.map((note) => note.midi)
  );

  const edits = [];
  edits[0] = 1;
  const edited = buildArrangement({ ...sourceOptions, melodyLock: lock, melodyEdits: edits });
  assert.equal(edited.melodyLocked, true);
  assert.equal(edited.lyricsMeta.edited, true);
  assert.notEqual(edited.lyricsMeta.fingerprint, same.lyricsMeta.fingerprint);
});
