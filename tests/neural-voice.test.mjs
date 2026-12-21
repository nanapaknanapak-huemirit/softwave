import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

import { Kit } from "../assets/js/instruments.js";
import {
  NEURAL_MANIFEST_URL,
  addSample,
  bankVoiceForPlan,
  foldMidiIntoBank,
  getNeuralBank,
  loadNeuralBank,
  mapConsonant,
  mapVowel,
  nearestVowel,
  neuralBankError,
  resetNeuralBank,
  synthesizePhrase,
  synthesizeVowelSample,
  unitInfo
} from "../assets/js/neural-voice.js";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("assets/audio/neural/manifest.json", root), "utf8"));

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function readWav(path) {
  const buf = readFileSync(path);
  assert.equal(buf.toString("ascii", 0, 4), "RIFF");
  assert.equal(buf.toString("ascii", 8, 12), "WAVE");
  let offset = 12;
  let fmt = null;
  let data = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    assert.ok(body + size <= buf.length, "WAV chunk fits inside the file");
    if (id === "fmt ") {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14)
      };
    } else if (id === "data") {
      data = { offset: body, size };
    }
    offset = body + size + (size % 2);
  }
  assert.ok(fmt && data, "WAV contains fmt and data chunks");
  const frameBytes = (fmt.bits / 8) * fmt.channels;
  return { buf, ...fmt, ...data, frames: data.size / frameBytes };
}

let realBankCache = null;

function loadRealBank() {
  if (realBankCache) return realBankCache;
  const voices = {};
  for (const [name, voice] of Object.entries(manifest.voices)) {
    const wav = readWav(new URL(`assets/audio/neural/${voice.file}`, root));
    const samples = new Float32Array(wav.frames);
    for (let i = 0; i < wav.frames; i += 1) {
      samples[i] = wav.buf.readInt16LE(wav.offset + i * 2) / 32768;
    }
    voices[name] = {
      data: samples,
      sampleRate: wav.sampleRate,
      vowels: voice.vowels,
      units: voice.units
    };
  }
  realBankCache = {
    sampleRate: manifest.sampleRate,
    referenceHz: manifest.referenceHz,
    referenceMidi: manifest.referenceMidi,
    manifest,
    voices
  };
  return realBankCache;
}

function zeroCrossingHz(signal, sampleRate, startSeconds, endSeconds) {
  const start = Math.max(1, Math.floor(startSeconds * sampleRate));
  const end = Math.min(signal.length, Math.floor(endSeconds * sampleRate));
  const crossings = [];
  for (let i = start; i < end; i += 1) {
    const a = signal[i - 1];
    const b = signal[i];
    if (a <= 0 && b > 0) {
      const fraction = -a / (b - a);
      crossings.push((i - 1 + fraction) / sampleRate);
    }
  }
  assert.ok(crossings.length >= 3, "signal has enough zero crossings to measure pitch");
  return (crossings.length - 1) / (crossings[crossings.length - 1] - crossings[0]);
}

function sineSource(hz, seconds = 0.1, sampleRate = 44100, amplitude = 0.5) {
  const length = Math.round(seconds * sampleRate);
  const data = new Float32Array(length);
  for (let i = 0; i < length; i += 1) data[i] = Math.sin((2 * Math.PI * hz * i) / sampleRate) * amplitude;
  return data;
}

function periodicSource(hz, periods = 22, sampleRate = 44100, amplitude = 0.5) {
  const length = Math.round((periods * sampleRate) / hz);
  const data = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.sin((2 * Math.PI * periods * i) / length) * amplitude;
  }
  return { data, hz: (periods * sampleRate) / length };
}

function syntheticBank() {
  const sampleRate = 44100;
  const data = new Float32Array(25000);
  const aa55Source = periodicSource(midiToHz(55));
  const aa60Source = periodicSource(midiToHz(60));
  const ey57Source = periodicSource(midiToHz(57), 22, 44100, 0.25);
  const ax57Source = periodicSource(midiToHz(57));
  const aa55 = { offset: 0, length: aa55Source.data.length, midi: 55, hz: aa55Source.hz, gain: 1 };
  const aa60Unit = { offset: 5000, length: aa60Source.data.length, midi: 60, hz: aa60Source.hz, gain: 1 };
  const ey57 = { offset: 9200, length: ey57Source.data.length, midi: 57, hz: ey57Source.hz, gain: 1 };
  const ax57 = { offset: 14200, length: ax57Source.data.length, midi: 57, hz: ax57Source.hz, gain: 1 };
  data.set(aa55Source.data, aa55.offset);
  data.set(aa60Source.data, aa60Unit.offset);
  data.set(ey57Source.data, ey57.offset);
  data.set(ax57Source.data, ax57.offset);
  const h = { offset: 21000, length: 441, kind: "consonant", gain: 1 };
  const l = { offset: 22000, length: 2205, kind: "consonant", gain: 1 };
  data.fill(0.25, h.offset, h.offset + h.length);
  data.fill(-0.25, l.offset, l.offset + l.length);
  return {
    sampleRate,
    referenceMidi: 57,
    referenceHz: 220,
    voices: {
      female: {
        sampleRate,
        data,
        vowels: { aa: [aa55, aa60Unit], ey: [ey57], ax: [ax57] },
        units: { hh: h, l }
      }
    }
  };
}

test("local CHiAKi bank manifest and WAV files are complete and self-consistent", () => {
  assert.equal(NEURAL_MANIFEST_URL, "assets/audio/neural/manifest.json");
  assert.equal(manifest.version, 2);
  assert.match(manifest.engine, /CHiAKi \(DiffSinger\)/);
  assert.equal(manifest.credit, "Vocal: CHiAKi (DiffSinger)");
  assert.equal(manifest.phonemizer, "OpenUtau.Core.DiffSinger.DiffSingerEnglishPhonemizer");
  assert.ok(manifest.license.length > 0);
  assert.equal(manifest.sampleRate, 44100);
  assert.equal(manifest.vowels.length, 16);
  assert.equal(manifest.consonants.length, 24);
  assert.deepEqual(Object.keys(manifest.voices).sort(), ["female", "male"]);
  assert.deepEqual(manifest.voices.female.pitches, [55, 59, 63, 67, 71, 75, 79]);
  assert.deepEqual(manifest.voices.male.pitches, [43, 47, 51, 55, 59, 63, 67]);
  for (const [name, voice] of Object.entries(manifest.voices)) {
    assert.equal(voice.sampleRate, manifest.sampleRate);
    assert.equal(voice.file, `chiaki-${name}.wav`);
    const file = new URL(`assets/audio/neural/${voice.file}`, root);
    assert.ok(statSync(file).size > 3_000_000, `${voice.file} contains the full bank`);
    const wav = readWav(file);
    assert.equal(wav.format, 1);
    assert.equal(wav.channels, 1);
    assert.equal(wav.bits, 16);
    assert.equal(wav.sampleRate, manifest.sampleRate);
    assert.deepEqual(Object.keys(voice.vowels).sort(), [...manifest.vowels].sort());
    assert.deepEqual(Object.keys(voice.units).sort(), [...manifest.consonants].sort());
    let end = 0;
    for (const [key, list] of Object.entries(voice.vowels)) {
      assert.equal(list.length, 7, `${name} vowel ${key} has all seven pitches`);
      assert.deepEqual(list.map((unit) => unit.midi).sort((a, b) => a - b), voice.pitches);
      for (const unit of list) {
        assert.ok(Number.isInteger(unit.offset) && Number.isInteger(unit.length));
        assert.ok(unit.offset >= 0 && unit.length > 0 && unit.offset + unit.length <= wav.frames);
        assert.ok(unit.gain > 0);
        assert.ok(Math.abs(unit.hz - midiToHz(unit.midi)) < 0.05);
        end = Math.max(end, unit.offset + unit.length);
      }
    }
    for (const [key, unit] of Object.entries(voice.units)) {
      assert.equal(unit.kind, "consonant", `${name} ${key}`);
      assert.ok(Number.isInteger(unit.offset) && Number.isInteger(unit.length));
      assert.ok(unit.offset >= 0 && unit.length > 0 && unit.offset + unit.length <= wav.frames);
      assert.ok(unit.gain > 0);
      end = Math.max(end, unit.offset + unit.length);
    }
    assert.ok(end <= wav.frames);
  }
});

test("bank helpers map spellings, plan profiles and manifest units", () => {
  assert.equal(mapVowel("schwa"), "ax");
  assert.equal(mapVowel("AA"), "aa");
  assert.equal(mapVowel("iy"), "iy");
  assert.equal(mapConsonant("j"), "jh");
  assert.equal(mapConsonant("H"), "hh");
  assert.equal(mapConsonant("x"), "k");
  assert.equal(mapConsonant("sh"), "sh");
  assert.equal(bankVoiceForPlan({ formantType: "male" }), "male");
  assert.equal(bankVoiceForPlan({ formantType: "female" }), "female");
  assert.equal(bankVoiceForPlan({ formantType: "blend" }), "female");
  assert.equal(bankVoiceForPlan(null), "female");

  const bank = loadRealBank();
  assert.equal(unitInfo(bank, "female", "aa", "vowel").midi, 55);
  assert.equal(unitInfo(bank, "male", "hh", "consonant").kind, "consonant");
  assert.equal(unitInfo(bank, "female", "hh", "consonant").kind, "consonant");
  assert.equal(unitInfo(bank, "female", "aa", "consonant"), null);
  assert.equal(unitInfo(bank, "female", "not-a-vowel", "vowel"), null);
  assert.equal(unitInfo(bank, "robot", "aa", "vowel"), null);
});

test("nearestVowel skips invalid ranges, falls back to schwa and compares pitch", () => {
  const data = new Float32Array(1100);
  for (let i = 0; i < data.length; i += 1) data[i] = i / 1000;
  const unit = (midi, offset, length = 100) => ({
    offset,
    length,
    midi,
    hz: midiToHz(midi),
    gain: 1
  });
  const bank = {
    sampleRate: 44100,
    referenceMidi: 57,
    referenceHz: 220,
    voices: {
      female: {
        sampleRate: 44100,
        data,
        vowels: {
          aa: [unit(55, 0), unit(59, 100), unit(63, 200)],
          ax: [unit(57, 300)],
          bad: [unit(59, 1050)]
        },
        units: {}
      }
    }
  };
  const high = nearestVowel(bank, "female", "aa", midiToHz(60));
  assert.equal(high.unit.midi, 59);
  assert.equal(high.sampleRate, 44100);
  assert.equal(high.samples[0], data[100]);
  const low = nearestVowel(bank, "female", "aa", 150);
  assert.equal(low.unit.midi, 55);
  const fallback = nearestVowel(bank, "female", "schwa", 230);
  assert.equal(fallback.unit.midi, 57);
  assert.equal(nearestVowel(bank, "female", "bad", 220), null);
  assert.equal(nearestVowel(bank, "male", "aa", 220), null);
  assert.equal(nearestVowel(bank, "female", "missing", 220)?.unit.midi, 57);
  assert.equal(nearestVowel(bank, "female", "", 220)?.unit.midi, 57);
});

test("foldMidiIntoBank folds out-of-range notes by octaves and keeps in-range notes", () => {
  const bank = {
    sampleRate: 44100,
    voices: {
      female: {
        data: new Float32Array(0),
        vowels: {
          aa: manifest.voices.female.pitches.map((midi, index) => ({
            offset: index,
            length: 1,
            midi,
            hz: midiToHz(midi),
            gain: 1
          }))
        },
        units: {}
      }
    }
  };
  assert.equal(foldMidiIntoBank(bank, "female", 60), 60);
  assert.equal(foldMidiIntoBank(bank, "female", 54), 54);
  assert.equal(foldMidiIntoBank(bank, "female", 80), 80);
  assert.equal(foldMidiIntoBank(bank, "female", 82), 70);
  assert.equal(foldMidiIntoBank(bank, "female", 50), 62);
  assert.equal(foldMidiIntoBank(bank, "female", 36), 60);
  assert.equal(foldMidiIntoBank(bank, "male", 60), 60);
  assert.equal(foldMidiIntoBank({ voices: {} }, "female", 60), 60);
  assert.ok(Number.isNaN(foldMidiIntoBank(bank, "female", "not-a-note")));
});

test("synthesizeVowelSample resamples pitch, compensates output rate and sustains phase", () => {
  const source = sineSource(220, 0.1);
  const direct = synthesizeVowelSample(source, {
    sampleRate: 44100,
    sourceSampleRate: 44100,
    hz: 220,
    unitHz: 220,
    duration: 0.5
  });
  assert.equal(direct.length, 22050);
  assert.ok(Math.abs(zeroCrossingHz(direct, 44100, 0.1, 0.45) - 220) < 0.5);

  const shifted = synthesizeVowelSample(source, {
    sampleRate: 48000,
    sourceSampleRate: 44100,
    hz: 330,
    unitHz: 220,
    duration: 0.45
  });
  assert.equal(shifted.length, 21600);
  assert.ok(Math.abs(zeroCrossingHz(shifted, 48000, 0.08, 0.4) - 330) < 0.8);

  const held = synthesizeVowelSample(source, {
    sampleRate: 44100,
    sourceSampleRate: 44100,
    hz: 220,
    unitHz: 220,
    duration: 1.2
  });
  assert.equal(held.length, 52920);
  assert.ok(Math.abs(zeroCrossingHz(held, 44100, 0.02, 0.09) - 220) < 0.6);
  assert.ok(Math.abs(zeroCrossingHz(held, 44100, 0.55, 0.68) - 220) < 0.6);
  assert.ok(Math.abs(zeroCrossingHz(held, 44100, 1.0, 1.15) - 220) < 0.6);
});

test("synthesizeVowelSample applies delayed vibrato and breath without breaking bounds", () => {
  const source = sineSource(220, 0.1);
  const base = { sampleRate: 44100, sourceSampleRate: 44100, hz: 220, unitHz: 220, duration: 0.5 };
  const plain = synthesizeVowelSample(source, { ...base, vibrato: 0 });
  const delayed = synthesizeVowelSample(source, { ...base, vibrato: 1, vibratoDelay: 0.14 });
  const beforeDelay = Math.floor(0.13 * 44100);
  assert.deepEqual(delayed.subarray(0, beforeDelay), plain.subarray(0, beforeDelay));
  let maxDiff = 0;
  for (let i = beforeDelay; i < plain.length; i += 1) {
    maxDiff = Math.max(maxDiff, Math.abs(delayed[i] - plain[i]));
  }
  assert.ok(maxDiff > 0.001, "vibrato changes the signal after its delay");
  const early = zeroCrossingHz(delayed, 44100, 0.05, 0.13);
  const late = zeroCrossingHz(delayed, 44100, 0.3, 0.45);
  assert.ok(Math.abs(early - 220) < 0.8);
  assert.ok(Math.abs(late - 220) < 15);
  assert.notEqual(late, early);

  const breathy = synthesizeVowelSample(source, { ...base, breath: 1, seed: 2.5 });
  let breathDiff = 0;
  for (let i = 0; i < plain.length; i += 1) {
    assert.ok(Number.isFinite(breathy[i]));
    breathDiff = Math.max(breathDiff, Math.abs(breathy[i] - plain[i]));
  }
  assert.ok(breathDiff > 0.001);
  assert.ok(Math.max(...breathy) < 1.2 && Math.min(...breathy) > -1.2);

  const empty = synthesizeVowelSample(new Float32Array(0), { ...base, duration: 0.25 });
  assert.equal(empty.length, 11025);
  assert.ok(empty.every((sample) => sample === 0));
});

test("addSample resamples, fades, truncates and respects target bounds", () => {
  const source = Float32Array.from([0.2, 0.4, 0.6, 0.8, 1, 0.8, 0.6, 0.4, 0.2, 0]);
  const target = new Float32Array(100);
  addSample(target, {
    source,
    start: 10,
    gain: 0.5,
    sampleRate: 10,
    sourceSampleRate: 10,
    fadeIn: 0.003,
    fadeOut: 0.006
  });
  assert.equal(target[9], 0);
  assert.equal(target[10], 0);
  assert.ok(Math.abs(target[14] - 0.5) < 1e-6);
  assert.equal(target[19], 0);
  assert.equal(target[20], 0);

  const limited = new Float32Array(30);
  addSample(limited, {
    source,
    start: 0,
    sampleRate: 10,
    sourceSampleRate: 10,
    maxSeconds: 0.4,
    fadeIn: 0.0001,
    fadeOut: 0.0001
  });
  assert.equal(limited[0], 0);
  assert.ok(Math.abs(limited[1] - 0.4) < 1e-6);
  assert.ok(Math.abs(limited[2] - 0.6) < 1e-6);
  assert.equal(limited[3], 0);
  assert.equal(limited[4], 0);

  const fast = new Float32Array(20);
  addSample(fast, {
    source,
    start: 0,
    rate: 2,
    sampleRate: 10,
    sourceSampleRate: 10,
    fadeIn: 0.0001,
    fadeOut: 0.0001
  });
  assert.equal(fast[0], 0);
  assert.ok(Math.abs(fast[1] - 0.6) < 1e-6);
  assert.ok(Math.abs(fast[2] - 1) < 1e-6);
  assert.ok(Math.abs(fast[3] - 0.6) < 1e-6);
  assert.equal(fast[4], 0);

  const clipped = new Float32Array(4);
  addSample(clipped, { source, start: -2, sampleRate: 10, sourceSampleRate: 10 });
  assert.ok(clipped.some((sample) => sample !== 0));
  assert.ok(clipped.every(Number.isFinite));
  const unchanged = Float32Array.from([1, 2, 3]);
  addSample(unchanged, { source: new Float32Array([0.5]), start: 0, sampleRate: 10, sourceSampleRate: 10 });
  assert.deepEqual([...unchanged], [1, 2, 3]);
});

test("synthesizePhrase places consonant prerolls, codas and digital silence without Diction", () => {
  const bank = syntheticBank();
  const notes = [
    {
      beat: 1,
      dur: 1,
      midi: 57,
      vowel: "aa",
      onset: ["h"],
      coda: ["l"],
      velocity: 0.8
    }
  ];
  const options = {
    sampleRate: 44100,
    secondsPerBeat: 0.5,
    settings: { diction: 1, breath: 0, vibrato: 0 },
    style: { consonantGain: 1, consonantLength: 1, vibratoDepth: 1, breath: 1, glide: 1, attack: 1, release: 1 },
    plan: { level: 1 },
    leadIn: 0.14
  };
  const phrase = synthesizePhrase(bank, "female", notes, options);
  assert.equal(phrase.startBeat, 1);
  assert.equal(phrase.leadIn, 0.14);
  assert.equal(phrase.data.length, Math.ceil((0.5 + 0.14 + 0.25) * 44100));
  const beatFrame = Math.round(0.14 * 44100);
  const onsetStart = beatFrame - Math.round(0.03 * 44100);
  const onsetEnergy = phrase.data.slice(onsetStart, beatFrame).reduce((sum, value) => sum + Math.abs(value), 0);
  assert.ok(onsetEnergy > 0.05, "sampled onset consonant pre-rolls before the beat");
  assert.ok(phrase.data.every(Number.isFinite));
  assert.ok(Math.max(...phrase.data) <= 0.98 + 1e-6);

  const noDiction = synthesizePhrase(bank, "female", notes, {
    ...options,
    settings: { ...options.settings, diction: 0 }
  });
  assert.equal(
    noDiction.data.slice(onsetStart, beatFrame).reduce((sum, value) => sum + Math.abs(value), 0),
    0,
    "Diction 0 leaves the pre-roll silent"
  );
  let codaDiff = 0;
  const noteEnd = beatFrame + Math.round(0.5 * 44100);
  for (let i = noteEnd - 1000; i < noteEnd; i += 1) {
    codaDiff = Math.max(codaDiff, Math.abs(phrase.data[i] - noDiction.data[i]));
  }
  assert.ok(codaDiff > 0.0005, "sampled coda consonant adds to the note end");

  const noVocal = synthesizePhrase(bank, "female", [], options);
  assert.equal(noVocal.data.length, 0);
  assert.equal(noVocal.leadIn, 0.14);
  const unknownVoice = synthesizePhrase(bank, "male", notes, options);
  assert.equal(unknownVoice.data.length, 0);

  const folded = synthesizePhrase(bank, "female", [{ ...notes[0], midi: 81, onset: [], coda: [] }], options);
  assert.ok(folded.data.some((sample) => Math.abs(sample) > 0.01), "notes outside the bank fold by octaves");
});

test("synthesizePhrase ends each syllable before the next beat and starts the next vowel on it", () => {
  const bank = syntheticBank();
  const options = {
    sampleRate: 44100,
    secondsPerBeat: 0.5,
    settings: { diction: 1, breath: 0, vibrato: 0 },
    style: {
      consonantGain: 1,
      consonantLength: 1,
      vibratoDepth: 1,
      breath: 1,
      glide: 1,
      attack: 0.01,
      release: 0.01
    },
    plan: { level: 1 },
    leadIn: 0.14
  };
  const notes = [
    {
      beat: 0,
      dur: 1,
      midi: 57,
      vowel: "aa",
      onset: [],
      coda: ["l"],
      velocity: 0.8,
      humanizeMs: 12
    },
    {
      beat: 1,
      dur: 1,
      midi: 57,
      vowel: "aa",
      onset: [],
      coda: [],
      velocity: 0.8
    }
  ];
  const phrase = synthesizePhrase(bank, "female", notes, options);
  const sampleRate = 44100;
  const beatFrame = Math.round(phrase.leadIn * sampleRate);
  const nextBeat = beatFrame + Math.round(0.5 * sampleRate);
  const codaFrames = Math.round(0.05 * sampleRate);
  const codaStart = nextBeat - codaFrames;
  let min = Infinity;
  let max = -Infinity;
  for (let i = codaStart + 220; i < nextBeat - 660; i += 1) {
    min = Math.min(min, phrase.data[i]);
    max = Math.max(max, phrase.data[i]);
  }
  assert.ok(max - min < 0.02, "the first vowel has ended before the coda");
  assert.ok(max < -0.05, "the coda fills the tail before the next beat");
  let energy = 0;
  for (let i = nextBeat + Math.round(0.02 * sampleRate); i < nextBeat + Math.round(0.06 * sampleRate); i += 1) {
    energy += Math.abs(phrase.data[i]);
  }
  assert.ok(energy > 0.1, "the next vowel starts on its melody beat");
  const withoutHumanize = synthesizePhrase(
    bank,
    "female",
    notes.map(({ humanizeMs, ...note }) => note),
    options
  );
  assert.deepEqual(phrase.data, withoutHumanize.data);
});

test("synthesizePhrase glides diphthongs in the tail and keeps pitch at 44.1 and 48 kHz", () => {
  const bank = syntheticBank();
  const options = {
    sampleRate: 44100,
    secondsPerBeat: 0.5,
    settings: { diction: 0, breath: 0, vibrato: 0 },
    style: { consonantGain: 1, consonantLength: 1, vibratoDepth: 1, breath: 1, glide: 1, attack: 1, release: 1 },
    plan: { level: 1 }
  };
  const note = { beat: 0, dur: 1, midi: 57, vowel: "aa", glide: "ey", onset: [], coda: [], velocity: 0.8 };
  const glide = synthesizePhrase(bank, "female", [note], options);
  const plain = synthesizePhrase(bank, "female", [{ ...note, glide: "" }], options);
  const midi57 = midiToHz(57);
  assert.ok(Math.abs(midi57 - 220) < 0.01);
  assert.ok(Math.abs(zeroCrossingHz(plain.data, 44100, 0.18, 0.38) - midi57) < 0.5);
  assert.ok(Math.abs(zeroCrossingHz(glide.data, 44100, 0.12, 0.22) - midi57) < 0.5);
  let tailDiff = 0;
  for (let i = Math.round(0.34 * 44100); i < Math.round(0.5 * 44100); i += 1) {
    tailDiff = Math.max(tailDiff, Math.abs(glide.data[i] - plain.data[i]));
  }
  assert.ok(tailDiff > 0.01, "diphthong replaces the note tail with the glide vowel");

  const at48k = synthesizePhrase(bank, "female", [note], { ...options, sampleRate: 48000 });
  assert.ok(Math.abs(zeroCrossingHz(at48k.data, 48000, 0.12, 0.42) - midi57) < 0.7);
  assert.equal(plain.data.length, Math.ceil((0.5 + 0.14 + 0.25) * 44100));
  assert.equal(at48k.data.length, Math.ceil((0.5 + 0.14 + 0.25) * 48000));
});

test("synthesizePhrase honors plan level, detune, velocity and the 0.98 peak guard", () => {
  const source = syntheticBank();
  const loud = {
    ...source,
    voices: {
      female: {
        ...source.voices.female,
        data: new Float32Array(source.voices.female.data.length).fill(1)
      }
    }
  };
  const options = {
    sampleRate: 44100,
    secondsPerBeat: 0.5,
    settings: { diction: 0, breath: 0, vibrato: 0 },
    style: { consonantGain: 1, consonantLength: 1, vibratoDepth: 1, breath: 1, glide: 1, attack: 1, release: 1 }
  };
  const phrase = synthesizePhrase(
    loud,
    "female",
    [
      { beat: 0, dur: 2, midi: 57, vowel: "aa", onset: [], coda: [], velocity: 1 },
      { beat: 0.5, dur: 2, midi: 57, vowel: "aa", onset: [], coda: [], velocity: 1 }
    ],
    { ...options, plan: { level: 2 } }
  );
  const peak = Math.max(...phrase.data);
  assert.ok(peak <= 0.98 + 1e-6);
  assert.ok(peak > 0.9, "loud overlapping layers are scaled to the peak guard");

  const quiet = synthesizePhrase(
    source,
    "female",
    [{ beat: 0, dur: 1, midi: 57, vowel: "aa", onset: [], coda: [], velocity: 0.25 }],
    { ...options, plan: { level: 1 } }
  );
  const loudOne = synthesizePhrase(
    source,
    "female",
    [{ beat: 0, dur: 1, midi: 57, vowel: "aa", onset: [], coda: [], velocity: 0.5 }],
    { ...options, plan: { level: 1 } }
  );
  const detuned = synthesizePhrase(
    source,
    "female",
    [{ beat: 0, dur: 1, midi: 57, vowel: "aa", onset: [], coda: [], velocity: 0.25 }],
    { ...options, plan: { level: 1, detune: 20 } }
  );
  const quietPeak = Math.max(...quiet.data);
  const loudPeak = Math.max(...loudOne.data);
  assert.ok(Math.abs(quietPeak / loudPeak - 0.5) < 0.02);
  assert.ok(Math.abs(detuned.data.length - quiet.data.length) < 10);
  let detuneDiff = 0;
  for (let i = Math.floor(0.1 * 44100); i < Math.min(quiet.data.length, detuned.data.length); i += 1) {
    detuneDiff = Math.max(detuneDiff, Math.abs(quiet.data[i] - detuned.data[i]));
  }
  assert.ok(detuneDiff > 0.001);
});

test("both shipped CHiAKi voices synthesize finite, audible phrases", () => {
  const bank = loadRealBank();
  for (const voiceName of ["female", "male"]) {
    const phrase = synthesizePhrase(
      bank,
      voiceName,
      [
        {
          beat: 0,
          dur: 1,
          midi: 60,
          vowel: "aa",
          glide: "ey",
          onset: ["h"],
          coda: ["n"],
          velocity: 0.8
        },
        {
          beat: 1,
          dur: 0.75,
          midi: 64,
          vowel: "iy",
          glide: "",
          onset: ["l"],
          coda: ["s"],
          velocity: 0.7
        }
      ],
      {
        sampleRate: 48000,
        secondsPerBeat: 0.5,
        settings: { diction: 0.7, breath: 0.3, vibrato: 0.35 },
        style: { consonantGain: 1, consonantLength: 1, vibratoDepth: 1, breath: 1, glide: 1, attack: 1, release: 1 },
        plan: { level: 1 }
      }
    );
    assert.equal(phrase.startBeat, 0);
    assert.ok(phrase.leadIn >= 0.14);
    assert.equal(phrase.data.length, Math.ceil(((1.75 * 0.5) + phrase.leadIn + 0.25) * 48000));
    let peak = 0;
    let energy = 0;
    for (const sample of phrase.data) {
      assert.ok(Number.isFinite(sample));
      const magnitude = Math.abs(sample);
      peak = Math.max(peak, magnitude);
      energy += sample * sample;
    }
    const rms = Math.sqrt(energy / phrase.data.length);
    assert.ok(peak <= 0.98 + 1e-6, `${voiceName} peak stays under the guard`);
    assert.ok(peak > 0.02, `${voiceName} is audible`);
    assert.ok(rms > 0.004, `${voiceName} has usable body`);
  }
});

function mockManifest(overrides = {}) {
  return {
    version: 99,
    sampleRate: 44100,
    referenceMidi: 57,
    referenceHz: 220,
    voices: {
      female: {
        file: "female.wav",
        sampleRate: 44100,
        vowels: { aa: [{ offset: 0, length: 8, midi: 57, hz: 220, gain: 1 }] },
        units: { h: { offset: 8, length: 4, kind: "consonant", gain: 1 } }
      },
      male: {
        file: "male.wav",
        sampleRate: 44100,
        vowels: { aa: [{ offset: 0, length: 8, midi: 50, hz: 146.83, gain: 1 }] },
        units: {}
      }
    },
    ...overrides
  };
}

function installBrowserMocks(t, handler, decode) {
  const keys = ["document", "fetch", "OfflineAudioContext", "webkitOfflineAudioContext"];
  const saved = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  class FakeOfflineAudioContext {
    constructor(channels, length, sampleRate) {
      this.sampleRate = sampleRate;
    }
    decodeAudioData(bytes) {
      return decode(bytes);
    }
  }
  globalThis.document = { baseURI: "https://studio.test/softwave/index.html" };
  globalThis.fetch = handler;
  globalThis.OfflineAudioContext = FakeOfflineAudioContext;
  globalThis.webkitOfflineAudioContext = undefined;
  resetNeuralBank();
  t.after(() => {
    resetNeuralBank();
    for (const key of keys) {
      if (saved.get(key)) Object.defineProperty(globalThis, key, saved.get(key));
      else delete globalThis[key];
    }
  });
}

const okResponse = (payload) => ({
  ok: true,
  status: 200,
  json: async () => payload,
  arrayBuffer: async () => new ArrayBuffer(16)
});

test("loadNeuralBank fetches local files once, decodes and caches the bank", async (t) => {
  const requests = [];
  installBrowserMocks(
    t,
    async (url) => {
      const href = String(url);
      requests.push(href);
      if (href === "https://studio.test/softwave/assets/audio/neural/manifest.json") {
        return okResponse(mockManifest());
      }
      if (href === "https://studio.test/softwave/assets/audio/neural/female.wav") {
        return okResponse(null);
      }
      if (href === "https://studio.test/softwave/assets/audio/neural/male.wav") {
        return okResponse(null);
      }
      return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    },
    async (bytes) => {
      assert.ok(bytes instanceof ArrayBuffer);
      return {
        numberOfChannels: 1,
        sampleRate: 44100,
        getChannelData: () => new Float32Array(12).fill(0.25)
      };
    }
  );
  assert.equal(getNeuralBank(), null);
  assert.equal(neuralBankError(), null);
  const [first, second] = await Promise.all([loadNeuralBank(), loadNeuralBank()]);
  assert.equal(first, second);
  assert.equal(getNeuralBank(), first);
  assert.equal(neuralBankError(), null);
  assert.equal(first.version, 99);
  assert.equal(first.sampleRate, 44100);
  assert.equal(first.referenceHz, 220);
  assert.equal(first.voices.female.data.length, 12);
  assert.equal(first.voices.male.data.length, 12);
  assert.equal(first.voices.female.data[0], 0.25);
  assert.deepEqual(Object.keys(first.voices).sort(), ["female", "male"]);
  assert.equal((await loadNeuralBank()).version, 99);
  assert.equal(requests.length, 3);
  assert.ok(requests.some((url) => url.endsWith("/softwave/assets/audio/neural/manifest.json")));
  assert.ok(requests.some((url) => url.endsWith("/softwave/assets/audio/neural/female.wav")));
  assert.ok(requests.some((url) => url.endsWith("/softwave/assets/audio/neural/male.wav")));
});

test("loadNeuralBank caches failures, supports retry and rejects invalid bank units", async (t) => {
  let attempts = 0;
  installBrowserMocks(
    t,
    async (url) => {
      const href = String(url);
      if (href.endsWith("manifest.json")) {
        attempts += 1;
        if (attempts === 1) return { ok: false, status: 503, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
        return okResponse(mockManifest());
      }
      return okResponse(null);
    },
    async () => ({
      numberOfChannels: 1,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(12)
    })
  );
  await assert.rejects(loadNeuralBank(), /manifest failed \(503\)/);
  const failure = neuralBankError();
  assert.ok(failure instanceof Error);
  assert.equal(getNeuralBank(), null);
  await assert.rejects(loadNeuralBank(), /manifest failed \(503\)/);
  assert.equal(attempts, 1, "a cached failure does not keep fetching");
  const retried = await loadNeuralBank("", { retry: true });
  assert.equal(retried.version, 99);
  assert.equal(attempts, 2);
  assert.equal(neuralBankError(), null);
});

test("loadNeuralBank rejects out-of-range manifest slices without publishing a bank", async (t) => {
  const bad = mockManifest();
  bad.voices.female.units.h.offset = 10;
  installBrowserMocks(
    t,
    async (url) => (String(url).endsWith("manifest.json") ? okResponse(bad) : okResponse(null)),
    async () => ({
      numberOfChannels: 1,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(12)
    })
  );
  await assert.rejects(loadNeuralBank(), /out-of-range consonant/);
  assert.equal(getNeuralBank(), null);
  assert.match(neuralBankError().message, /out-of-range/);
});

test("loadNeuralBank works with an explicit local base in Node", async (t) => {
  installBrowserMocks(
    t,
    async (url) => (String(url).endsWith("manifest.json") ? okResponse(mockManifest()) : okResponse(null)),
    async () => ({
      numberOfChannels: 1,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(12)
    })
  );
  delete globalThis.document;
  const bank = await loadNeuralBank("https://static.test/root/");
  assert.equal(bank.referenceMidi, 57);
  assert.equal(bank.voices.female.sampleRate, 44100);
});

test("loadNeuralBank shares an in-flight retry with non-retry callers", async (t) => {
  let calls = 0;
  let release = null;
  installBrowserMocks(
    t,
    async (url) => {
      const href = String(url);
      if (href.endsWith("manifest.json")) {
        calls += 1;
        if (calls === 1) {
          return { ok: false, status: 503, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
        }
        await new Promise((resolve) => {
          release = resolve;
        });
        return okResponse(mockManifest());
      }
      return okResponse(null);
    },
    async () => ({
      numberOfChannels: 1,
      sampleRate: 44100,
      getChannelData: () => new Float32Array(12)
    })
  );
  await assert.rejects(loadNeuralBank(), /manifest failed \(503\)/);
  const retry = loadNeuralBank("", { retry: true });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls, 2);
  const joined = loadNeuralBank();
  if (release) release();
  const [retried, shared] = await Promise.all([retry, joined]);
  assert.equal(retried, shared);
  assert.equal(retried.version, 99);
  assert.equal(calls, 2, "the retry is fetched once and shared");
  assert.equal(neuralBankError(), null);
});

test("Kit schedules neural phrases on the beat and keeps plan delay", async (t) => {
  const data = new Float32Array(2205).fill(0.25);
  const manifest = {
    version: 1,
    sampleRate: 44100,
    referenceMidi: 57,
    referenceHz: 220,
    voices: {
      female: {
        file: "female.wav",
        sampleRate: 44100,
        vowels: { aa: [{ offset: 0, length: data.length, midi: 57, hz: 220, gain: 1 }] },
        units: {}
      }
    }
  };
  installBrowserMocks(
    t,
    async (url) => (String(url).endsWith("manifest.json") ? okResponse(manifest) : okResponse(null)),
    async () => ({
      numberOfChannels: 1,
      sampleRate: 44100,
      getChannelData: () => data
    })
  );
  const bank = await loadNeuralBank();
  assert.equal(bank.voices.female.data.length, data.length);

  const ctx = {
    sampleRate: 44100,
    currentTime: 0,
    lastSource: null,
    createBuffer: (channels, length, sampleRate) => ({
      length,
      sampleRate,
      data: null,
      copyToChannel(source) {
        this.data = source;
      },
      getChannelData() {
        return this.data || new Float32Array(length);
      }
    }),
    createBufferSource() {
      const source = {
        buffer: null,
        started: null,
        connect() {},
        disconnect() {},
        addEventListener() {},
        start(when, offset) {
          this.started = { when, offset };
        }
      };
      ctx.lastSource = source;
      return source;
    },
    createBiquadFilter: () => ({
      type: "",
      frequency: { setValueAtTime() {} },
      Q: { setValueAtTime() {} },
      connect() {},
      disconnect() {}
    }),
    createStereoPanner: () => ({
      pan: { setValueAtTime() {} },
      connect() {},
      disconnect() {}
    })
  };
  const preset = {
    id: "test",
    tempo: 96,
    lead: { cutoff: 2400, wave: "triangle" },
    pad: { attack: 0.4 },
    reverb: { mix: 0.3 }
  };
  const kit = new Kit(
    ctx,
    preset,
    0.5,
    { voice: "female", diction: 0, breath: 0, vibrato: 0 },
    { test: preset }
  );
  const note = {
    beat: 1,
    dur: 1,
    midi: 57,
    vowel: "aa",
    glide: "",
    onset: [],
    coda: [],
    velocity: 0.8,
    humanizeMs: 8
  };
  kit.renderPhraseLayer(
    [note],
    1,
    2,
    {},
    [],
    { formantType: "female", level: 1, delay: 0.02 },
    0,
    false,
    0.5
  );
  assert.ok(ctx.lastSource?.started, "neural phrase schedules a buffer source");
  assert.ok(
    Math.abs(ctx.lastSource.started.when - (2 + 0.02 - 0.14)) < 1e-6,
    "the phrase buffer starts one lead-in before the beat"
  );
  assert.equal(ctx.lastSource.started.offset, 0);

  const rendered = ctx.lastSource.buffer.data;
  const beatFrame = Math.round(0.14 * 44100);
  const before = rendered.slice(0, beatFrame).reduce((sum, value) => sum + Math.abs(value), 0);
  const after = rendered
    .slice(beatFrame + Math.round(0.04 * 44100), beatFrame + Math.round(0.06 * 44100))
    .reduce((sum, value) => sum + Math.abs(value), 0);
  assert.ok(before < 1e-6, "timing humanize does not shift the vowel off the beat");
  assert.ok(after > 0.01, "the vowel is audible on the beat");

  kit.renderPhraseLayer(
    [note],
    0.5,
    2,
    {},
    [],
    { formantType: "female", level: 1, delay: 0.02 },
    0,
    false,
    0.5
  );
  assert.ok(
    Math.abs(ctx.lastSource.started.when - (2 + 0.25 + 0.02 - 0.14)) < 1e-6,
    "the lead-in keeps the first remaining note aligned when playback starts between notes"
  );
});
