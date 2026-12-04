import test from "node:test";
import assert from "node:assert/strict";

import { analyzeLyrics } from "../assets/js/lyrics.js";
import {
  fitWordsToMelody,
  melodyLockContext,
  melodyLockFromNotes,
  melodyLockMatches,
  melodyLockParam,
  normalizeMelodyLock,
  parseMelodyLockParam
} from "../assets/js/melody.js";

const PHRASE = "Automatic Lien as a Remedy";

function notesFor(count, dur = 1) {
  return Array.from({ length: count }, (_, index) => ({
    beat: index * dur,
    dur,
    midi: 60 + index,
    line: 0
  }));
}

test("normalizeMelodyLock sorts, clamps and keeps context", () => {
  const lock = normalizeMelodyLock({
    notes: [
      { beat: 2, dur: 1, midi: 70, line: 2 },
      { beat: 0, dur: 0.001, midi: 300, line: -4 },
      { beat: 1, dur: 1, midi: 62, line: 1 }
    ],
    barsPerLine: 2,
    capacity: 6,
    context: { key: 4, scale: "dorian", presetId: "lofi", medley: [], bars: 16 }
  });
  assert.deepEqual(lock.notes.map((note) => note.midi), [108, 62, 70]);
  assert.equal(lock.notes[0].dur, 0.05);
  assert.equal(lock.notes[0].line, 0);
  assert.equal(lock.barsPerLine, 2);
  assert.equal(lock.capacity, 6);
  assert.equal(lock.lines, 3);
  assert.equal(lock.context.key, 4);
  assert.equal(lock.context.scale, "dorian");
});

test("melody lock params round-trip", () => {
  const lock = normalizeMelodyLock({
    notes: [
      { beat: 0, dur: 1, midi: 60, line: 0 },
      { beat: 1.25, dur: 0.75, midi: 67, line: 1 }
    ],
    barsPerLine: 2,
    capacity: 4,
    lines: 2
  });
  const decoded = parseMelodyLockParam(melodyLockParam(lock));
  assert.ok(decoded);
  assert.deepEqual(decoded.notes, lock.notes);
  assert.equal(decoded.barsPerLine, 2);
  assert.equal(decoded.capacity, 4);
  assert.equal(decoded.lines, 2);
  assert.equal(parseMelodyLockParam("nonsense"), null);
  assert.equal(melodyLockParam(null), "");
});

test("melodyLockFromNotes uses lineIndex and context matching", () => {
  const context = {
    key: 4,
    scale: "dorian",
    presetId: "lofi",
    medley: [],
    bars: 16
  };
  const lock = melodyLockFromNotes(
    [
      { beat: 0, dur: 1, midi: 60, lineIndex: 0 },
      { beat: 1, dur: 1, midi: 62, lineIndex: 1 }
    ],
    { barsPerLine: 2, capacity: 4, context }
  );
  assert.equal(lock.lines, 2);
  assert.deepEqual(lock.notes.map((note) => note.line), [0, 1]);
  assert.equal(melodyLockMatches(lock, context), true);
  assert.equal(melodyLockMatches(lock, { ...context, key: 5 }), false);
  assert.equal(melodyLockContext(context).medley.length, 0);
});

test("fitWordsToMelody keeps a one-to-one match for identical words", () => {
  const notes = notesFor(10);
  const analysis = analyzeLyrics(PHRASE);
  const fitted = fitWordsToMelody(notes, analysis);
  assert.equal(fitted.notes.length, 10);
  assert.deepEqual(
    fitted.notes.map((note) => note.midi),
    notes.map((note) => note.midi)
  );
  assert.deepEqual(
    fitted.notes.map((note) => note.syllable),
    analysis.lines[0].syllableTokens
  );
  assert.equal(fitted.meta.locked, true);
  assert.equal(fitted.meta.overflowSyllables, 0);
  assert.equal(fitted.meta.placedLines, 1);
});

test("fitWordsToMelody merges notes for fewer syllables", () => {
  const notes = notesFor(10);
  const analysis = analyzeLyrics("Lien as a Remedy");
  const fitted = fitWordsToMelody(notes, analysis);
  assert.equal(fitted.notes.length, 6);
  assert.equal(fitted.notes[0].midi, 60);
  assert.equal(fitted.notes[0].beat, 0);
  assert.equal(fitted.notes[fitted.notes.length - 1].beat + fitted.notes[fitted.notes.length - 1].dur, 10);
  assert.equal(fitted.meta.overflowSyllables, 0);
});

test("fitWordsToMelody splits notes for extra syllables", () => {
  const notes = notesFor(10);
  const analysis = analyzeLyrics(`${PHRASE} today`);
  const fitted = fitWordsToMelody(notes, analysis);
  assert.equal(analysis.syllableCount, 12);
  assert.equal(fitted.notes.length, 12);
  assert.equal(fitted.meta.overflowSyllables, 0);
  const last = fitted.notes[fitted.notes.length - 1];
  assert.equal(last.beat + last.dur, 10);
  assert.equal(
    fitted.notes[fitted.notes.length - 1].syllable,
    analysis.lines[0].syllableTokens[analysis.lines[0].syllableTokens.length - 1]
  );
});

test("fitWordsToMelody redistributes notes when line count changes", () => {
  const notes = notesFor(10);
  const analysis = analyzeLyrics("Automatic Lien\nas a Remedy");
  assert.equal(analysis.lineCount, 2);
  assert.deepEqual(analysis.lines.map((line) => line.syllables), [5, 5]);
  const fitted = fitWordsToMelody(notes, analysis);
  assert.equal(fitted.notes.length, 10);
  assert.deepEqual(fitted.notes.map((note) => note.lineIndex), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
  assert.equal(fitted.meta.overflowLines, 0);
});

test("fitWordsToMelody reports syllables that cannot fit the grid", () => {
  const notes = [
    { beat: 0, dur: 0.3, midi: 60, line: 0 },
    { beat: 0.3, dur: 0.3, midi: 62, line: 0 }
  ];
  const analysis = analyzeLyrics(PHRASE);
  const fitted = fitWordsToMelody(notes, analysis);
  assert.equal(fitted.notes.length, 2);
  assert.equal(fitted.meta.overflowSyllables, 8);
});

test("fitWordsToMelody is deterministic", () => {
  const notes = notesFor(10);
  const analysis = analyzeLyrics(PHRASE);
  const a = fitWordsToMelody(notes, analysis);
  const b = fitWordsToMelody(notes, analysis);
  assert.deepEqual(a, b);
});
