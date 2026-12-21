import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_VOICE,
  VOICE_IDS,
  blendPlan,
  choirPlan,
  formantsFor,
  normalizeVoiceSettings,
  tuneFormants,
  VOCAL_STYLE_DEFAULT,
  vocalStyleFor,
  splitVowelGroups,
  syllablePhonemes,
  syllableVowels,
  voiceProfile,
  vowelKeyForGroup
} from "../assets/js/voice.js";
import { analyzeLine, buildLyricRhythm } from "../assets/js/lyrics.js";
import { articulationPlan, consonantPeak, MIN_CONSONANT_SECONDS, vocalOnsetLead } from "../assets/js/instruments.js";
import { PRESETS } from "../assets/js/presets.js";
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
  assert.equal(vowelKeyForGroup("ooi"), "oy");
  assert.equal(vowelKeyForGroup("ui"), "uw");
  assert.equal(vowelKeyForGroup("eu"), "uw");
  assert.equal(vowelKeyForGroup("ou"), "aw");
  assert.equal(vowelKeyForGroup("ie"), "iy");
  assert.equal(vowelKeyForGroup("eau"), "ow");
  assert.equal(vowelKeyForGroup(""), "schwa");
  assert.deepEqual(splitVowelGroups("mijn"), ["ei"]);
  assert.equal(vowelKeyForGroup(splitVowelGroups("mijn")[0]), "ey");
  assert.deepEqual(syllableVowels("zijn", 1), [{ token: "ey", vowel: "ey" }]);
});

test("syllableVowels keeps one entry per counted syllable", () => {
  assert.deepEqual(syllableVowels("mooi-e", 2), [
    { token: "oy", vowel: "oy" },
    { token: "eh", vowel: "eh" }
  ]);
  const silent = syllableVowels("hmm", 1);
  assert.deepEqual(silent, [{ token: "", vowel: "schwa" }]);
  const padded = syllableVowels("huis", 3);
  assert.equal(padded.length, 3);
  assert.ok(padded.every((entry) => entry.vowel === "uw"));
});

test("syllablePhonemes carries consonants into the lyric pipeline", () => {
  const hello = syllablePhonemes("hello", 2);
  assert.equal(hello.length, 2);
  assert.deepEqual(hello[0].onset, ["h"]);
  assert.deepEqual(hello[0].coda, ["l"]);
  assert.deepEqual(hello[1].onset, ["l"]);
  assert.equal(hello[0].vowel, "eh");
  const line = analyzeLine("hello world");
  assert.deepEqual(line.phonemes[0].onset, ["h"]);
  assert.deepEqual(line.phonemes[1].onset, ["l"]);
  assert.deepEqual(line.phonemes[2].coda, ["l", "d"]);
  const rhythm = buildLyricRhythm(line, 8, new Rng("phonemes"));
  assert.deepEqual(rhythm.notes[0].onset, ["h"]);
  assert.deepEqual(rhythm.notes[2].coda, ["l", "d"]);
});

test("analyzeLine attaches vowels to every syllable and note", () => {
  const line = analyzeLine("mooi-e lief-de");
  assert.equal(line.syllables, 4);
  assert.deepEqual(line.vowels, ["oy", "eh", "iy", "eh"]);
  assert.equal(line.syllableTokens.length, 4);
  const rhythm = buildLyricRhythm(line, 8, new Rng("vowels"));
  assert.equal(rhythm.notes.length, 4);
  assert.deepEqual(
    rhythm.notes.map((note) => note.vowel),
    line.vowels
  );
});

test("formants and voice profiles differ by voice type", () => {
  const female = formantsFor("aa", "female");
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
  assert.equal(blend.level, voiceProfile("female").level, "text blend now sings at lead level");
  assert.ok(blend.breath < 1, "text blend trims breath so the words stay clear");
});

test("blend plan layers a clear stereo double at lead power", () => {
  const plan = blendPlan();
  assert.equal(plan.length, 2);
  assert.deepEqual(plan, blendPlan());
  assert.ok(plan[0].detune < 0 && plan[1].detune > 0);
  assert.ok(plan.every((voice) => Math.abs(voice.detune) <= 2), "detune is subtle");
  assert.ok(plan[0].pan < 0 && plan[1].pan > 0);
  assert.ok(plan.every((voice) => Math.abs(voice.pan) <= 0.15), "the stereo spread stays focused");
  assert.ok(plan.every((voice) => voice.breath < 1), "breath does not blur the consonants");
  assert.ok(plan.every((voice) => voice.delay === 0), "both layers are time-aligned");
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

test("word-initial syllables articulate harder than mid-word syllables", () => {
  const mid = articulationPlan(0.6, false, 0.4, 1, null, false);
  const start = articulationPlan(0.6, false, 0.4, 1, null, true);
  assert.ok(start.level > mid.level);
  assert.ok(start.onsetBudget > mid.onsetBudget);
  assert.equal(start.codaBudget, mid.codaBudget);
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

test("vocal style follows the musical preset", () => {
  const lofi = vocalStyleFor(PRESETS.lofi);
  const synthwave = vocalStyleFor(PRESETS.synthwave);
  const ambient = vocalStyleFor(PRESETS.ambient);
  assert.ok(synthwave.consonantGain > lofi.consonantGain);
  assert.ok(lofi.consonantGain > ambient.consonantGain);
  assert.ok(synthwave.formantScale > ambient.formantScale);
  assert.ok(ambient.breath > synthwave.breath);
  assert.ok(ambient.glide > synthwave.glide);
  assert.ok(ambient.vibratoDepth > synthwave.vibratoDepth);
  assert.ok(ambient.attack > synthwave.attack);
  assert.ok(synthwave.dip < ambient.dip);
  assert.deepEqual(vocalStyleFor(PRESETS.lofi), lofi);
  assert.deepEqual(vocalStyleFor(null), vocalStyleFor({}));
  for (const value of Object.values(lofi)) {
    assert.ok(Number.isFinite(value) && value > 0);
  }
});

test("vocal styles stay in bounded ranges for every preset", () => {
  for (const preset of Object.values(PRESETS)) {
    const style = vocalStyleFor(preset);
    assert.ok(style.consonantGain >= 0.7 && style.consonantGain <= 1.3, preset.id);
    assert.ok(style.consonantLength >= 0.8 && style.consonantLength <= 1.25, preset.id);
    assert.ok(style.articulation >= 0.75 && style.articulation <= 1.25, preset.id);
    assert.ok(style.vibratoRate >= 4 && style.vibratoRate <= 6.1, preset.id);
    assert.ok(style.vibratoDepth >= 0.8 && style.vibratoDepth <= 1.9, preset.id);
    assert.ok(style.breath >= 0.75 && style.breath <= 1.5, preset.id);
    assert.ok(style.formantScale >= 0.9 && style.formantScale <= 1.05, preset.id);
    assert.ok(style.glide >= 0.7 && style.glide <= 1.7, preset.id);
    assert.ok(style.dip > 0.6 && style.dip <= 1.05, preset.id);
  }
  assert.ok(Object.isFrozen(VOCAL_STYLE_DEFAULT));
});

test("formant shift scales the vowel table", () => {
  const base = formantsFor("aa", "female");
  const bright = formantsFor("aa", "female", 1.1);
  const dark = formantsFor("aa", "female", 0.92);
  bright.forEach((entry, index) => {
    assert.ok(Math.abs(entry.frequency - base[index].frequency * 1.1) < 1e-9);
    assert.equal(entry.gain, base[index].gain);
  });
  assert.ok(dark[1].frequency < base[1].frequency);
  assert.deepEqual(formantsFor("aa", "female"), base);
});

test("high fundamentals tune the first formant and add presence", () => {
  const base = formantsFor("iy", "female");
  const low = formantsFor("iy", "female", 1, 180);
  assert.deepEqual(low, base);
  assert.deepEqual(tuneFormants(base, 0), base);

  const tuned = formantsFor("iy", "female", 1, 700);
  assert.ok(tuned[0].frequency > base[0].frequency);
  assert.ok(tuned[0].q < base[0].q);
  assert.equal(tuned[1].frequency, base[1].frequency);
  assert.equal(tuned[2].frequency, base[2].frequency);
  assert.equal(tuned.length, 4);
  assert.ok(tuned[3].frequency > 3000);
  assert.equal(formantsFor("iy", "female", 1, 700).length, 4);
});

test("style scales articulation budgets and consonant peak", () => {
  const base = articulationPlan(0.6, false, 0.4, 1);
  const styled = articulationPlan(0.6, false, 0.4, 1, {
    articulation: 1.3,
    onsetBudget: 1.2,
    codaBudget: 1.1
  });
  assert.ok(styled.level > base.level);
  assert.ok(styled.onsetBudget > base.onsetBudget);
  assert.ok(styled.codaBudget > base.codaBudget);
  const soft = consonantPeak(0.6, 0.7, 0.8, 0.8);
  const hard = consonantPeak(0.6, 0.7, 0.8, 1.2);
  assert.ok(hard > soft);
  assert.equal(consonantPeak(0.6, 0.7, 0.8), consonantPeak(0.6, 0.7, 0.8, 1));
});

test("vocal onset consonants pre-roll ahead of the beat", () => {
  const lead = vocalOnsetLead(0.12);
  assert.ok(lead > 0, "consonants start before the beat");
  assert.ok(lead <= 0.048 + 1e-9, "pre-roll stays subtle");
  assert.equal(vocalOnsetLead(0), 0);
  assert.equal(vocalOnsetLead(Number.NaN), 0);
  const tight = vocalOnsetLead(0.12, 0.02);
  assert.ok(tight <= 0.008 + 1e-9, "a close previous note limits the pre-roll");
  assert.equal(vocalOnsetLead(0.12, 0.005), 0);
  assert.ok(vocalOnsetLead(0.12, Infinity) >= tight);
});
