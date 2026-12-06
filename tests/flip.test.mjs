import test from "node:test";
import assert from "node:assert/strict";

import { buildArrangement } from "../assets/js/composer.js";
import { buildLineCards, lineAtBeat, previewEvents, syllableAtBeat } from "../assets/js/flip.js";

const OPTIONS = {
  seed: "flip it",
  prompt: "flip it",
  presetId: "lofi",
  key: 4,
  bars: 16,
  tempo: 90,
  variation: 0,
  mode: "lyrics",
  lyrics: "one two three\nfour five six\nseven eight\nnine ten",
  voice: "female"
};

test("buildLineCards pairs every lyric line with its melody notes", () => {
  const arrangement = buildArrangement(OPTIONS);
  const cards = buildLineCards(arrangement);
  assert.equal(cards.length, arrangement.lyricsMeta.lines.length);
  assert.equal(cards.length, 4);
  assert.equal(cards[0].text, "one two three");
  assert.equal(cards[1].stanza, 0);
  assert.ok(cards.every((card) => card.placed));
  for (const card of cards) {
    assert.ok(Number.isFinite(card.startBeat));
    assert.ok(Number.isFinite(card.endBeat));
    assert.ok(card.endBeat > card.startBeat);
    assert.ok(card.notes.length > 0);
    assert.deepEqual(
      card.notes.map((note) => note.midi),
      card.vocalNotes.map((note) => note.midi)
    );
    assert.equal(card.harmonyNotes.length, card.notes.length);
    assert.ok(card.harmonyNotes.every((note) => note.part === "harmony"));
    assert.ok(card.notes.every((note) => note.lineIndex === card.index));
  }
});

test("lineAtBeat finds the active line and clears outside the song", () => {
  const arrangement = buildArrangement(OPTIONS);
  const cards = buildLineCards(arrangement);
  assert.equal(lineAtBeat(cards, cards[0].startBeat + 0.01)?.index, cards[0].index);
  assert.equal(
    lineAtBeat(cards, cards[1].startBeat + 0.01)?.index,
    cards[1].index
  );
  assert.equal(lineAtBeat(cards, cards[0].startBeat - 1), null);
  assert.equal(lineAtBeat(cards, cards[cards.length - 1].endBeat + 1), null);
  assert.equal(lineAtBeat(cards, NaN), null);
});

test("syllableAtBeat returns the syllable under the playhead", () => {
  const arrangement = buildArrangement(OPTIONS);
  const card = buildLineCards(arrangement)[0];
  assert.equal(syllableAtBeat(card, card.notes[0].beat + 0.01), 0);
  assert.equal(syllableAtBeat(card, card.notes[1].beat + 0.01), 1);
  assert.equal(syllableAtBeat(card, card.startBeat - 1), -1);
  assert.equal(syllableAtBeat(null, 0), -1);
});

test("previewEvents returns only the requested line's vocal layers", () => {
  const arrangement = buildArrangement(OPTIONS);
  const preview = previewEvents(arrangement, 1);
  assert.ok(preview);
  assert.equal(preview.lineIndex, 1);
  assert.ok(preview.endBeat > preview.startBeat);
  assert.ok(preview.events.length > 0);
  assert.ok(preview.events.every((event) => event.lineIndex === 1));
  assert.deepEqual(
    [...new Set(preview.events.map((event) => event.part))].sort(),
    ["harmony", "melody", "vocals"]
  );
  for (const part of ["melody", "vocals", "harmony"]) {
    const expected = arrangement.parts[part].filter((note) => note.lineIndex === 1);
    assert.equal(preview.events.filter((event) => event.part === part).length, expected.length);
  }
  assert.equal(previewEvents(arrangement, 99), null);
});

test("unplaced lines are still rendered as cards", () => {
  const arrangement = buildArrangement({
    ...OPTIONS,
    bars: 8,
    lyrics: "one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\neleven\ntwelve"
  });
  const cards = buildLineCards(arrangement);
  assert.equal(cards.length, 12);
  assert.ok(cards.some((card) => !card.placed));
  for (const card of cards) {
    if (card.placed) {
      assert.ok(card.notes.length > 0);
      assert.ok(Number.isFinite(card.startBeat));
    } else {
      assert.equal(card.notes.length, 0);
      assert.equal(card.startBeat, null);
      assert.equal(card.endBeat, null);
      assert.equal(previewEvents(arrangement, card.index), null);
    }
  }
});
