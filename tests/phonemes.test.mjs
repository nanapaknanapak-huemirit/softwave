import test from "node:test";
import assert from "node:assert/strict";

import {
  CONSONANT_PROFILES,
  FUNCTION_WORDS,
  consonantKeysFor,
  consonantProfile,
  phonemizeWeakWord,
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
  assert.deepEqual(world[0].coda, ["l", "d"]);

  const strength = phonemizeWord("strength");
  assert.equal(strength.length, 1);
  assert.deepEqual(strength[0].onset, ["s", "t", "r"]);
  assert.deepEqual(strength[0].coda, ["ng", "th"]);
});

test("phonemizeWord handles Dutch vowel spellings and hyphens", () => {
  assert.deepEqual(phonemizeWord("zijn"), [
    { token: "ey", vowel: "ey", glide: "iy", onset: ["z"], coda: ["n"] }
  ]);
  assert.deepEqual(phonemizeWord("huis"), [
    { token: "uw", vowel: "uw", glide: null, onset: ["h"], coda: ["s"] }
  ]);
  const liefde = phonemizeWord("liefde");
  assert.equal(liefde.length, 2);
  assert.deepEqual(liefde[0].onset, ["l"]);
  assert.deepEqual(liefde[0].coda, ["f"]);
  assert.deepEqual(liefde[1].onset, ["d"]);
  const mooi = phonemizeWord("mooi-e");
  assert.equal(mooi.length, 2);
  assert.equal(mooi[0].token, "oy");
  assert.equal(mooi[1].token, "eh");
});

test("phonemizeWord falls back for words without vowels and handles qu", () => {
  assert.deepEqual(phonemizeWord("hmm"), [
    { token: "", vowel: "schwa", glide: null, onset: ["h", "m"], coda: [] }
  ]);
  assert.deepEqual(phonemizeWord("quick"), [
    { token: "ih", vowel: "ih", glide: null, onset: ["k", "w"], coda: ["k"] }
  ]);
});

test("syllablePhonemes pads and merges to the counted syllable total", () => {
  const padded = syllablePhonemes("huis", 3);
  assert.equal(padded.length, 3);
  assert.deepEqual(padded[0].onset, ["h"]);
  assert.deepEqual(padded[1].onset, []);
  assert.ok(padded.every((entry) => entry.vowel === "uw"));

  const merged = syllablePhonemes("beautiful", 2);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0].onset, ["b", "y"]);
  assert.deepEqual(merged[1].coda, ["l"]);

  assert.deepEqual(syllablePhonemes("hello", 0), []);
  assert.equal(syllablePhonemes("", 2).length, 2);
});

test("vowel helpers remain compatible with the voice module", () => {
  assert.deepEqual(splitVowelGroups("mooi-e"), ["ooi", "e"]);
  assert.equal(vowelKeyForGroup("ooi"), "oy");
  assert.equal(vowelKeyForGroup("ui"), "uw");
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

test("phonemizeWord handles plural and third-person suffixes", () => {
  const waters = phonemizeWord("waters");
  assert.equal(waters.length, 2);
  assert.equal(waters[0].vowel, "ao");
  assert.deepEqual(waters[1].coda, ["z"]);

  const makes = phonemizeWord("makes");
  assert.equal(makes.length, 1);
  assert.deepEqual(makes[0].coda, ["k", "s"]);

  const loves = phonemizeWord("loves");
  assert.deepEqual(loves[0].coda, ["v", "z"]);

  const kisses = phonemizeWord("kisses");
  assert.equal(kisses.length, 2);
  assert.equal(kisses[1].vowel, "ih");
  assert.deepEqual(kisses[1].coda, ["z"]);

  const voices = phonemizeWord("voices");
  assert.equal(voices.length, 2);
  assert.equal(voices[1].vowel, "ih");
  assert.deepEqual(voices[1].coda, ["z"]);
});

test("r-coloured vowels consume the following r without doubling it", () => {
  const better = phonemizeWord("better");
  assert.equal(better.length, 2);
  assert.equal(better[1].vowel, "er");
  assert.deepEqual(better[1].coda, []);

  const bird = phonemizeWord("bird");
  assert.equal(bird[0].vowel, "er");
  assert.deepEqual(bird[0].coda, ["d"]);

  const car = phonemizeWord("car");
  assert.equal(car[0].vowel, "aa");
  assert.deepEqual(car[0].coda, ["r"]);
});

test("weak forms reduce common unstressed function words", () => {
  assert.ok(FUNCTION_WORDS.has("the"));
  assert.ok(FUNCTION_WORDS.has("to"));
  assert.deepEqual(phonemizeWeakWord("to", 1), [
    { token: "schwa", vowel: "schwa", glide: null, onset: ["t"], coda: [] }
  ]);
  assert.deepEqual(phonemizeWeakWord("and", 1), [
    { token: "schwa", vowel: "schwa", glide: null, onset: [], coda: ["n", "d"] }
  ]);
  assert.equal(phonemizeWeakWord("garden", 2), null);
});

test("English spelling resolves irregular words, silent letters and suffixes", () => {
  const heard = phonemizeWord("heard");
  assert.equal(heard.length, 1);
  assert.equal(heard[0].vowel, "er");
  assert.deepEqual(heard[0].coda, ["d"]);

  const through = phonemizeWord("through");
  assert.equal(through.length, 1);
  assert.deepEqual(through[0].onset, ["th", "r"]);
  assert.equal(through[0].vowel, "uw");

  const anxious = phonemizeWord("anxious");
  assert.equal(anxious.length, 2);
  assert.deepEqual(anxious[0].coda, ["ng", "k"]);
  assert.deepEqual(anxious[1].onset, ["sh"]);
  assert.equal(anxious[1].vowel, "schwa");

  const island = phonemizeWord("island");
  assert.equal(island.length, 2);
  assert.equal(island[0].vowel, "ay");
  assert.deepEqual(island[1].onset, ["l"]);
  assert.deepEqual(island[1].coda, ["n", "d"]);

  const listen = phonemizeWord("listen");
  assert.equal(listen.length, 2);
  assert.deepEqual(listen[1].onset, ["s"]);
  assert.equal(listen[1].vowel, "schwa");
  assert.deepEqual(listen[1].coda, ["n"]);

  const nature = phonemizeWord("nature");
  assert.equal(nature[0].vowel, "ey");
  assert.deepEqual(nature[1].onset, ["ch"]);
  assert.equal(nature[1].vowel, "er");

  const special = phonemizeWord("special");
  assert.deepEqual(special[special.length - 1].onset, ["sh"]);
  assert.equal(special[special.length - 1].vowel, "schwa");
  assert.deepEqual(special[special.length - 1].coda, ["l"]);

  const famous = phonemizeWord("famous");
  assert.deepEqual(famous[famous.length - 1].onset, ["m"]);
  assert.equal(famous[famous.length - 1].vowel, "schwa");
  assert.deepEqual(famous[famous.length - 1].coda, ["s"]);

  const vision = phonemizeWord("vision");
  assert.deepEqual(vision[vision.length - 1].onset, ["zh"]);
  assert.deepEqual(vision[vision.length - 1].coda, ["n"]);

  const question = phonemizeWord("question");
  assert.deepEqual(question[0].onset, ["k", "w"]);
  assert.deepEqual(question[question.length - 1].onset, ["ch"]);
  assert.deepEqual(question[question.length - 1].coda, ["n"]);

  const action = phonemizeWord("action");
  assert.deepEqual(action[action.length - 1].onset, ["sh"]);
  assert.deepEqual(action[action.length - 1].coda, ["n"]);
});

test("phonemizeWord sings plural silent-e and narrative words clearly", () => {
  const ancient = phonemizeWord("ancient");
  assert.equal(ancient.length, 2);
  assert.equal(ancient[0].vowel, "ey");
  assert.deepEqual(ancient[0].coda, ["n"]);
  assert.deepEqual(ancient[1].onset, ["sh"]);
  assert.equal(ancient[1].vowel, "schwa");

  const tales = phonemizeWord("tales");
  assert.equal(tales.length, 1);
  assert.deepEqual(tales[0].onset, ["t"]);
  assert.equal(tales[0].vowel, "ey");
  assert.deepEqual(tales[0].coda, ["l", "z"]);

  const untold = phonemizeWord("untold");
  assert.equal(untold.length, 2);
  assert.equal(untold[0].vowel, "ah");
  assert.equal(untold[1].vowel, "ow");
  assert.deepEqual(untold[1].coda, ["l", "d"]);

  const golden = phonemizeWord("golden");
  assert.equal(golden.length, 2);
  assert.equal(golden[0].vowel, "ow");
  assert.equal(golden[1].vowel, "schwa");

  const secrets = phonemizeWord("secrets");
  assert.equal(secrets.length, 2);
  assert.equal(secrets[0].vowel, "iy");
  assert.deepEqual(secrets[secrets.length - 1].coda, ["t", "s"]);

  const echoes = phonemizeWord("echoes");
  assert.equal(echoes.length, 2);
  assert.equal(echoes[0].vowel, "eh");
  assert.deepEqual(echoes[1].onset, ["k"]);
  assert.equal(echoes[1].vowel, "ow");
  assert.deepEqual(echoes[1].coda, ["z"]);

  const forevermore = phonemizeWord("forevermore");
  assert.equal(forevermore.length, 4);
  assert.deepEqual(forevermore.map((entry) => entry.vowel), ["ao", "eh", "er", "ao"]);
});
