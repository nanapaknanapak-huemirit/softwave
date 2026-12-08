import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_VOICE,
  VOICE_IDS,
  blendPlan,
  choirPlan,
  formantsFor,
  normalizeVoiceSettings,
  splitVowelGroups,
  syllablePhonemes,
  syllableVowels,
  voiceProfile,
  vowelKeyForGroup
} from "../assets/js/voice.js";
import { analyzeLine, buildLyricRhythm } from "../assets/js/lyrics.js";
import { articulationPlan, consonantPeak, MIN_CONSONANT_SECONDS } from "../assets/js/instruments.js";
import { Rng } from "../assets/js/seed.js";

test("normalizeVoiceSettings repairs types and clamps controls", () => {
  assert.deepEqual(normalizeVoiceSettings(), DEFAULT_VOICE);
  const settings = normalizeVoiceSettings({
    voice: "choir",
    vibrato: 3,
    breath: -1,
    diction: 4,
    choirSize: 99
  });
  assert.equal(settings.voice, "choir");
  assert.equal(settings.vibrato, 1);
  assert.equal(settings.breath, 0);
  assert.equal(settings.diction, 1);
  assert.equal(settings.choirSize, 5);
  assert.equal(normalizeVoiceSettings({ diction: -2 }).diction, 0);
  assert.equal(normalizeVoiceSettings({ voice: "robot" }).voice, "none");
  for (const id of VOICE_IDS) {
    assert.equal(normalizeVoiceSettings({ voice: id }).voice, id);
  }
});

test("vowel groups map common English and Dutch spellings", () => {
  assert.deepEqual(splitVowelGroups("mooi-e"), ["ooi", "e"]);
  assert.deepEqual(splitVowelGroups("lief-de"), ["ie", "e"]);
  assert.equal(vowelKeyForGroup("ooi"), "o");
  assert.equal(vowelKeyForGroup("ui"), "u");
  assert.equal(vowelKeyForGroup("eu"), "u");
  assert.equal(vowelKeyForGroup("ou"), "o");
  assert.equal(vowelKeyForGroup("ie"), "i");
  assert.equal(vowelKeyForGroup("eau"), "o");
  assert.equal(vowelKeyForGroup(""), "schwa");
  assert.deepEqual(splitVowelGroups("mijn"), ["ei"]);
  assert.equal(vowelKeyForGroup(splitVowelGroups("mijn")[0]), "e");
  assert.deepEqual(syllableVowels("zijn", 1), [{ token: "ei", vowel: "e" }]);
});

test("syllableVowels keeps one entry per counted syllable", () => {
  assert.deepEqual(syllableVowels("mooi-e", 2), [
    { token: "ooi", vowel: "o" },
    { token: "e", vowel: "e" }
  ]);
  const silent = syllableVowels("hmm", 1);
  assert.deepEqual(silent, [{ token: "", vowel: "schwa" }]);
  const padded = syllableVowels("huis", 3);
  assert.equal(padded.length, 3);
  assert.ok(padded.every((entry) => entry.vowel === "u"));
});

test("syllablePhonemes carries consonants into the lyric pipeline", () => {
  const hello = syllablePhonemes("hello", 2);
  assert.equal(hello.length, 2);
  assert.deepEqual(hello[0].onset, ["h"]);
  assert.deepEqual(hello[0].coda, ["l"]);
  assert.deepEqual(hello[1].onset, ["l"]);
  assert.equal(hello[0].vowel, "e");
  const line = analyzeLine("hello world");
  assert.deepEqual(line.phonemes[0].onset, ["h"]);
  assert.deepEqual(line.phonemes[1].onset, ["l"]);
  assert.deepEqual(line.phonemes[2].coda, ["r", "l", "d"]);
  const rhythm = buildLyricRhythm(line, 8, new Rng("phonemes"));
  assert.deepEqual(rhythm.notes[0].onset, ["h"]);
  assert.deepEqual(rhythm.notes[2].coda, ["r", "l", "d"]);
});

test("analyzeLine attaches vowels to every syllable and note", () => {
  const line = analyzeLine("mooi-e lief-de");
  assert.equal(line.syllables, 4);
  assert.deepEqual(line.vowels, ["o", "e", "i", "e"]);
  assert.equal(line.syllableTokens.length, 4);
  const rhythm = buildLyricRhythm(line, 8, new Rng("vowels"));
  assert.equal(rhythm.notes.length, 4);
  assert.deepEqual(
    rhythm.notes.map((note) => note.vowel),
    line.vowels
  );
});

test("formants and voice profiles differ by voice type", () => {
  const female = formantsFor("a", "female");
  const male = formantsFor("a", "male");
  assert.equal(female.length, 3);
  assert.equal(male.length, 3);
  assert.notEqual(female[0].frequency, male[0].frequency);
  assert.ok(female.every((entry) => entry.frequency > 0 && entry.q > 0));

  assert.equal(voiceProfile("female").octaveShift, 0);
  assert.equal(voiceProfile("male").octaveShift, -12);
  assert.equal(voiceProfile("male").formantType, "male");
  assert.equal(voiceProfile("unknown").voice, "female");

  const blend = voiceProfile("blend");
  assert.equal(blend.formantType, "female");
  assert.ok(blend.level < voiceProfile("female").level, "text blend sits under the lead voices");
  assert.ok(blend.breath > 1, "text blend adds a little more breath");
});

test("blend plan layers two detuned voices at the same power", () => {
  const plan = blendPlan();
  assert.equal(plan.length, 2);
  assert.deepEqual(plan, blendPlan());
  assert.ok(plan[0].detune < 0 && plan[1].detune > 0);
  assert.ok(plan[0].pan < 0 && plan[1].pan > 0);
  assert.ok(plan.every((voice) => voice.breath > 1));
  const power = plan.reduce((sum, voice) => sum + voice.level * voice.level, 0);
  assert.ok(Math.abs(power - voiceProfile("blend").level ** 2) < 1e-9);
});

test("choir plans are deterministic and bounded", () => {
  for (const size of [3, 4, 5]) {
    const plan = choirPlan(size);
    assert.equal(plan.length, size);
    assert.deepEqual(plan, choirPlan(size));
    assert.ok(plan.every((voice) => Math.abs(voice.pan) <= 1));
    assert.ok(plan.some((voice) => voice.octaveShift === -12));
  }
  assert.equal(choirPlan(1).length, 3);
  assert.equal(choirPlan(9).length, 5);
});

test("choir plans keep a constant combined level across sizes", () => {
  const power = [3, 4, 5].map((size) =>
    choirPlan(size).reduce((sum, voice) => sum + voice.level * voice.level, 0)
  );
  for (const total of power) {
    assert.ok(Math.abs(total - 0.55 * 0.55 * 3) < 1e-9);
  }
});

test("diction plan strengthens syllable consonants but stays bounded", () => {
  const soft = articulationPlan(0.2, true, 0.4);
  const strong = articulationPlan(0.9, true, 0.4);
  assert.ok(strong.level > soft.level);
  assert.ok(strong.onsetBudget >= soft.onsetBudget);
  assert.ok(strong.codaBudget >= soft.codaBudget);
  for (const plan of [soft, strong, articulationPlan(1, false, 2), articulationPlan(0.6, true, 0.08)]) {
    assert.ok(plan.level >= 0 && plan.level <= 1);
    assert.ok(plan.onsetBudget > 0 && plan.codaBudget > 0);
    assert.ok(Number.isFinite(plan.level));
  }
  assert.ok(MIN_CONSONANT_SECONDS >= 0.015, "plosives keep an audible minimum length");
});

test("quieter blend/choir layers keep proportionally quieter consonants", () => {
  const full = articulationPlan(0.8, false, 0.5, 1);
  const soft = articulationPlan(0.8, false, 0.5, 0.5);
  assert.ok(soft.level < full.level);
  assert.ok(Math.abs(soft.level - full.level * 0.5) < 1e-9);
});

test("consonantPeak boosts bursts, clamps, and tracks level", () => {
  const raw = 0.2 * 0.6 * 0.8;
  const peak = consonantPeak(0.2, 0.6, 0.8);
  assert.ok(peak > raw, "burst is boosted above the raw product");
  assert.ok(peak <= 1);
  assert.ok(peak > consonantPeak(0.2, 0.3, 0.8));
  assert.equal(consonantPeak(1, 1, 1), 1);
  assert.ok(consonantPeak(0, 1, 1) >= 0.0001);
});
