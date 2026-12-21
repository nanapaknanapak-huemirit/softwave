import test from "node:test";
import assert from "node:assert/strict";

import {
  analyzeLine,
  analyzeLyrics,
  buildLyricRhythm,
  countSyllables,
  lyricSummary,
  melodyFingerprint,
  planLyricPhrases
} from "../assets/js/lyrics.js";
import { Rng } from "../assets/js/seed.js";

test("countSyllables handles common words", () => {
  assert.equal(countSyllables("hello"), 2);
  assert.equal(countSyllables("world"), 1);
  assert.equal(countSyllables("the"), 1);
  assert.equal(countSyllables("make"), 1);
  assert.equal(countSyllables("table"), 2);
  assert.equal(countSyllables("little"), 2);
  assert.equal(countSyllables("rhythm"), 1);
  assert.equal(countSyllables("don't"), 1);
  assert.equal(countSyllables("beautiful"), 3);
  assert.equal(countSyllables("well-known"), 2);
  assert.equal(countSyllables("42"), 1);
  assert.equal(countSyllables("hmm"), 1);
  assert.equal(countSyllables(""), 0);
});

test("analyzeLine records words, syllables and word stress", () => {
  const line = analyzeLine("Hello world");
  assert.equal(line.text, "Hello world");
  assert.deepEqual(line.words, ["Hello", "world"]);
  assert.equal(line.syllables, 3);
  assert.deepEqual(line.stress, [false, true, true]);
});

test("analyzeLine carries approximate consonants per syllable", () => {
  const line = analyzeLine("strength and hello");
  assert.equal(line.syllables, 4);
  assert.deepEqual(line.phonemes[0].onset, ["s", "t", "r"]);
  assert.deepEqual(line.phonemes[0].coda, ["ng", "th"]);
  assert.deepEqual(line.phonemes[2].onset, ["h"]);
  assert.deepEqual(line.phonemes[3].onset, ["l"]);
  const rhythm = buildLyricRhythm(line, 8, new Rng("consonants"));
  assert.deepEqual(rhythm.notes[0].onset, ["s", "t", "r"]);
  assert.deepEqual(rhythm.notes[0].coda, ["ng", "th"]);
  assert.deepEqual(rhythm.notes[2].onset, ["h"]);
});

test("analyzeLyrics keeps stanzas and totals", () => {
  const analysis = analyzeLyrics("Hello world\n\nSecond line here\nThird line");
  assert.equal(analysis.lineCount, 3);
  assert.equal(analysis.stanzaCount, 2);
  assert.equal(analysis.syllableCount, 9);
  assert.equal(analysis.lines[0].stanza, 0);
  assert.equal(analysis.lines[1].stanza, 1);
  assert.equal(analysis.lines[2].stanza, 1);
});

test("analyzeLyrics ignores bracket section labels", () => {
  const text = [
    "[Verse]",
    "Hello world",
    "Second line here",
    "",
    "[Chorus 2]",
    "Third line"
  ].join("\r\n");
  const analysis = analyzeLyrics(text);
  assert.equal(analysis.lineCount, 3);
  assert.equal(analysis.stanzaCount, 2);
  assert.equal(analysis.lines[0].text, "Hello world");
  assert.equal(analysis.lines[2].text, "Third line");
  assert.equal(analysis.lines[2].stanza, 1);
});

test("analyzeLyrics treats standalone section labels as unsung stanza breaks", () => {
  const text = [
    "First line",
    "",
    "Chorus)",
    "Second line",
    "",
    "Verse 2:",
    "Third line"
  ].join("\n");
  const analysis = analyzeLyrics(text);
  assert.equal(analysis.hasStructure, false);
  assert.equal(analysis.sectionCount, 1);
  assert.equal(analysis.lineCount, 3);
  assert.equal(analysis.syllableCount, 7);
  assert.equal(analysis.stanzaCount, 3);
  assert.deepEqual(
    analysis.lines.map((line) => ({ text: line.text, stanza: line.stanza })),
    [
      { text: "First line", stanza: 0 },
      { text: "Second line", stanza: 1 },
      { text: "Third line", stanza: 2 }
    ]
  );
  const lyric = analyzeLyrics("Chorus of angels\nChorus)");
  assert.equal(lyric.lineCount, 1);
  assert.equal(lyric.lines[0].text, "Chorus of angels");
});

test("planLyricPhrases fits lines into the available bars", () => {
  const lines = analyzeLyrics("one line\ntwo line\nthree line\nfour line").lines;
  const roomy = planLyricPhrases(lines, 8);
  assert.equal(roomy.barsPerLine, 2);
  assert.equal(roomy.capacity, 4);
  assert.equal(roomy.placed.length, 4);
  assert.equal(roomy.extra.length, 0);

  const tight = planLyricPhrases(lines, 3);
  assert.equal(tight.barsPerLine, 1);
  assert.equal(tight.capacity, 3);
  assert.equal(tight.placed.length, 3);
  assert.equal(tight.extra.length, 1);

  const empty = planLyricPhrases([], 8);
  assert.equal(empty.capacity, 0);
  assert.equal(empty.placed.length, 0);
});

test("buildLyricRhythm gives one note per syllable and caps overflow", () => {
  const line = analyzeLine("one two three four");
  const roomy = buildLyricRhythm(line, 8, new Rng("rhythm"));
  assert.equal(roomy.notes.length, 4);
  assert.equal(roomy.overflow, 0);
  for (const note of roomy.notes) {
    assert.ok(note.beat >= 0 && note.beat < 8);
    assert.ok(note.dur > 0);
  }

  const crowded = analyzeLine("a a a a a a a a a a a a a a a a a a a a");
  const tight = buildLyricRhythm(crowded, 4, new Rng("rhythm"));
  assert.equal(tight.notes.length, 16);
  assert.equal(tight.overflow, 4);
});

test("buildLyricRhythm is deterministic", () => {
  const line = analyzeLine("original melody guide");
  const a = buildLyricRhythm(line, 8, new Rng("same"));
  const b = buildLyricRhythm(line, 8, new Rng("same"));
  assert.deepEqual(a.notes, b.notes);
});

test("buildLyricRhythm spreads a sparse line across its measures", () => {
  const line = analyzeLine("one two three");
  const rhythm = buildLyricRhythm(line, 8, new Rng("spread"), 4);
  assert.equal(rhythm.notes.length, 3);
  assert.equal(rhythm.notes[0].beat, 0);
  assert.ok(rhythm.notes.some((note) => note.beat >= 4));
  for (let i = 1; i < rhythm.notes.length; i += 1) {
    assert.ok(rhythm.notes[i].beat > rhythm.notes[i - 1].beat);
  }
  const last = rhythm.notes[rhythm.notes.length - 1];
  assert.ok(last.beat >= 4 && last.beat + last.dur <= 8);
  assert.ok(last.beat + last.dur >= 7);
});

test("buildLyricRhythm marks word starts and ends for articulation", () => {
  const line = analyzeLine("Hello darkness my old friend");
  assert.deepEqual(line.wordStart, [true, false, true, false, true, true, true]);
  assert.deepEqual(line.wordEnd, [false, true, false, true, true, true, true]);
  const rhythm = buildLyricRhythm(line, 8, new Rng("boundary"), 4);
  assert.equal(rhythm.notes.length, 7);
  assert.deepEqual(rhythm.notes.map((note) => note.wordStart), line.wordStart);
  assert.deepEqual(rhythm.notes.map((note) => note.wordEnd), line.wordEnd);
});

test("buildLyricRhythm keeps notes inside the phrase and leaves a breath", () => {
  const line = analyzeLine("one two three four five");
  for (const beats of [4, 8]) {
    const rhythm = buildLyricRhythm(line, beats, new Rng(`breath-${beats}`), 4);
    for (const note of rhythm.notes) {
      assert.ok(note.beat >= 0 && note.beat < beats);
      assert.ok(note.beat + note.dur <= beats);
    }
    const last = rhythm.notes[rhythm.notes.length - 1];
    assert.ok(last.beat + last.dur <= beats);
    assert.ok(beats - (last.beat + last.dur) >= 0.25);
  }
});

test("melodyFingerprint is stable and lyrics-sensitive", () => {
  const notes = [
    { midi: 60 },
    { midi: 62 },
    { midi: 64 }
  ];
  const a = melodyFingerprint("seed", "hello", notes);
  const b = melodyFingerprint("seed", "hello", notes);
  const c = melodyFingerprint("seed", "goodbye", notes);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{8}$/);
});

test("lyricSummary formats the live hint", () => {
  const summary = lyricSummary("Hello world\nSecond line");
  assert.equal(summary.lineCount, 2);
  assert.equal(summary.syllableCount, 6);
  assert.equal(summary.text, "2 lines · 6 syllables");
});

test("analyzeLine spells syllables and resolves English endings", () => {
  const line = analyzeLine("Hidden deep in waters blue.");
  assert.equal(line.syllables, 7);
  assert.deepEqual(line.syllableTokens, [
    "hid",
    "den",
    "deep",
    "in",
    "wa",
    "ters",
    "blue"
  ]);
  assert.deepEqual(
    line.phonemes.map((entry) => entry.vowel),
    ["ih", "schwa", "iy", "ih", "ao", "er", "uw"]
  );
  assert.deepEqual(line.phonemes[5].coda, ["z"]);
});

test("analyzeLine reduces unstressed function words", () => {
  const line = analyzeLine("The light of the moon");
  assert.deepEqual(line.stress, [false, true, false, false, true]);
  assert.deepEqual(
    line.vowels,
    ["schwa", "ay", "schwa", "schwa", "uw"]
  );
  assert.deepEqual(line.phonemes[2].onset, []);
  assert.deepEqual(line.phonemes[2].coda, ["v"]);

  const hold = analyzeLine("Hold on");
  assert.deepEqual(hold.stress, [true, true]);
  assert.deepEqual(hold.vowels, ["ow", "aa"]);
});

test("analyzeLine stresses common non-initial words", () => {
  assert.deepEqual(analyzeLine("about tonight").stress, [false, true, false, true]);
  assert.deepEqual(analyzeLine("I believe in you").stress, [false, true, false, false, true]);
});

test("analyzeLine counts every line of the shared map song", () => {
  assert.equal(analyzeLine("Ancient maps in hands old,").syllables, 6);
  assert.equal(analyzeLine("Tales of lands untold.").syllables, 5);
  assert.equal(analyzeLine("Golden lines on pages worn,").syllables, 7);
  assert.equal(analyzeLine("Secrets lost but never torn.").syllables, 7);
  assert.equal(analyzeLine("Oh, the maps remain true,").syllables, 6);
  assert.equal(analyzeLine("Hidden deep in waters blue.").syllables, 7);
  assert.equal(analyzeLine("Were they myths or lore?").syllables, 5);
  assert.equal(analyzeLine("Echoes call forevermore.").syllables, 7);
});
