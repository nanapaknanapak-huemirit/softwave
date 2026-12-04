import test from "node:test";
import assert from "node:assert/strict";

import {
  CONSONANT_PROFILES,
  consonantKeysFor,
  consonantProfile,
  phonemizeWord,
  splitVowelGroups,
  syllablePhonemes,
  vowelKeyForGroup
} from "../assets/js/phonemes.js";

test("consonantKeysFor handles digraphs, clusters and soft letters", () => {
  assert.deepEqual(consonantKeysFor("sh"), ["sh"]);
  assert.deepEqual(consonantKeysFor("ch"), ["ch"]);
  assert.deepEqual(consonantKeysFor("th"), ["th"]);
  assert.deepEqual(consonantKeysFor("ph"), ["f"]);
  assert.deepEqual(consonantKeysFor("ck"), ["k"]);
  assert.deepEqual(consonantKeysFor("qu"), ["k", "w"]);
  assert.deepEqual(consonantKeysFor("x"), ["k", "s"]);
  assert.deepEqual(consonantKeysFor("sch"), ["s", "k"]);
  assert.deepEqual(consonantKeysFor("ll"), ["l"]);
  assert.deepEqual(consonantKeysFor("cent"), ["s", "n", "t"]);
  assert.deepEqual(consonantKeysFor(""), []);
});

test("phonemizeWord assigns onsets and codas around vowels", () => {
  const hello = phonemizeWord("hello");
  assert.equal(hello.length, 2);
  assert.deepEqual(hello[0].onset, ["h"]);
  assert.deepEqual(hello[0].coda, ["l"]);
  assert.deepEqual(hello[1].onset, ["l"]);

  const world = phonemizeWord("world");
  assert.equal(world.length, 1);
  assert.deepEqual(world[0].onset, ["w"]);
  assert.deepEqual(world[0].coda, ["r", "l", "d"]);

  const strength = phonemizeWord("strength");
  assert.equal(strength.length, 1);
  assert.deepEqual(strength[0].onset, ["s", "t", "r"]);
  assert.deepEqual(strength[0].coda, ["ng", "th"]);
});

test("phonemizeWord handles Dutch vowel spellings and hyphens", () => {
  assert.deepEqual(phonemizeWord("zijn"), [
    { token: "ei", vowel: "e", onset: ["z"], coda: ["n"] }
  ]);
  assert.deepEqual(phonemizeWord("huis"), [
    { token: "ui", vowel: "u", onset: ["h"], coda: ["s"] }
  ]);
  const liefde = phonemizeWord("liefde");
  assert.equal(liefde.length, 2);
  assert.deepEqual(liefde[0].onset, ["l"]);
  assert.deepEqual(liefde[0].coda, ["f"]);
  assert.deepEqual(liefde[1].onset, ["d"]);
  const mooi = phonemizeWord("mooi-e");
  assert.equal(mooi.length, 2);
  assert.equal(mooi[0].token, "ooi");
  assert.equal(mooi[1].token, "e");
});

test("phonemizeWord falls back for words without vowels and handles qu", () => {
  assert.deepEqual(phonemizeWord("hmm"), [
    { token: "", vowel: "schwa", onset: ["h", "m"], coda: [] }
  ]);
  assert.deepEqual(phonemizeWord("quick"), [
    { token: "i", vowel: "i", onset: ["k", "w"], coda: ["k"] }
  ]);
});

test("syllablePhonemes pads and merges to the counted syllable total", () => {
  const padded = syllablePhonemes("huis", 3);
  assert.equal(padded.length, 3);
  assert.deepEqual(padded[0].onset, ["h"]);
  assert.deepEqual(padded[1].onset, []);
  assert.ok(padded.every((entry) => entry.vowel === "u"));

  const merged = syllablePhonemes("beautiful", 2);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0].onset, ["b"]);
  assert.deepEqual(merged[1].coda, ["l"]);

  assert.deepEqual(syllablePhonemes("hello", 0), []);
  assert.equal(syllablePhonemes("", 2).length, 2);
});

test("vowel helpers remain compatible with the voice module", () => {
  assert.deepEqual(splitVowelGroups("mooi-e"), ["ooi", "e"]);
  assert.equal(vowelKeyForGroup("ooi"), "o");
  assert.equal(vowelKeyForGroup("ui"), "u");
});

test("consonant profiles are deterministic and voice-aware", () => {
  assert.deepEqual(consonantProfile("s", "female"), consonantProfile("s", "female"));
  const female = consonantProfile("s", "female");
  const male = consonantProfile("s", "male");
  assert.equal(female.kind, "fricative");
  assert.ok(male.center < female.center);
  assert.ok(male.gain > female.gain);
  assert.equal(consonantProfile("not-real").kind, CONSONANT_PROFILES.h.kind);
  for (const profile of Object.values(CONSONANT_PROFILES)) {
    assert.ok(profile.center > 0);
    assert.ok(profile.duration > 0);
    assert.ok(profile.gain > 0);
  }
});
