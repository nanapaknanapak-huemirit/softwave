#!/usr/bin/env node
/**
 * Build the neural singing-voice bank from CHiAKi (DiffSinger) using OpenUtau.Cli.
 *
 * Dev-time only. The voicebank and CLI live under tools/ (git-ignored); only the
 * rendered bank WAV and manifest are committed. This script writes plain 16-bit WAV.
 *
 * The bank stores every vowel at seven real pitches (4-semitone spacing, ±2-semitone
 * runtime resample), so the run-time singer can play the nearest recorded pitch
 * with only a tiny resample and keep CHiAKi's natural timbre instead of
 * resynthesising a wavetable. Consonants are rendered once at the reference pitch.
 *
 * Usage:
 *   node scripts/build-voice-bank.mjs --voice female --genc 0
 *   node scripts/build-voice-bank.mjs --voice male --genc 70
 *   node scripts/build-voice-bank.mjs --all
 *
 * Env:
 *   OPENTAU_CLI   path to OpenUtau.Cli (default tools/ou/OpenUtau.Cli)
 *   CHIAKI_SINGER singer dir (default tools/ou/Singers/Chiaki)
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(process.cwd());
const CLI = process.env.OPENTAU_CLI || join(root, "tools/ou/OpenUtau.Cli");
const SINGER = process.env.CHIAKI_SINGER || join(root, "tools/ou/Singers/Chiaki");
const OUT_DIR = join(root, "assets/audio/neural");
const WORK = join(root, "tools/phase0/bank-work");
const PHONEMIZER = "OpenUtau.Core.DiffSinger.DiffSingerEnglishPhonemizer";
const REF_MIDI = 57;
const REF_HZ = 220;
const SAMPLE_RATE = 44100;
const VOWEL_SECONDS = 0.35;
const VOWEL_RMS = 0.16;
const VOWEL_PEAK_CEILING = 0.8;
const CONSONANT_PEAKS = {
  p: 0.24,
  b: 0.26,
  t: 0.24,
  d: 0.26,
  k: 0.24,
  g: 0.26,
  f: 0.3,
  v: 0.3,
  s: 0.3,
  z: 0.3,
  sh: 0.3,
  zh: 0.3,
  th: 0.3,
  dh: 0.3,
  hh: 0.3,
  ch: 0.3,
  jh: 0.3,
  m: 0.34,
  n: 0.34,
  ng: 0.34,
  l: 0.34,
  r: 0.34,
  w: 0.34,
  y: 0.34
};

const VOWELS = ["aa", "ae", "ah", "ao", "aw", "ax", "ay", "eh", "er", "ey", "ih", "iy", "ow", "oy", "uh", "uw"];
const CONSONANTS = [
  "p", "b", "t", "d", "k", "g", "f", "v", "s", "z", "sh", "zh",
  "th", "dh", "hh", "ch", "jh", "m", "n", "ng", "l", "r", "w", "y"
];

// 4-semitone spacing keeps the run-time resample within ±2 semitones (~12% formant
// shift, imperceptible for a stylised guide vocal). Female covers 55-79, male 43-67.
const PITCHES = {
  female: [55, 59, 63, 67, 71, 75, 79],
  male: [43, 47, 51, 55, 59, 63, 67]
};
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToName(midi) {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (Number(midi) - 69) / 12);
}

function round(value, places = 4) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function run(args) {
  const result = spawnSync(CLI, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${args[0]} failed (${result.status})\n${result.stderr || result.stdout}`);
  }
  return result.stdout;
}

function readWav(path) {
  const buf = readFileSync(path);
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error(`Not a WAV: ${path}`);
  }
  let offset = 12;
  let fmt = null;
  let data = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14)
      };
    } else if (id === "data") {
      data = buf.subarray(body, body + size);
    }
    offset = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`Bad WAV: ${path}`);
  if (fmt.format !== 1 || fmt.bits !== 16) throw new Error(`Expected 16-bit PCM: ${path}`);
  const channels = fmt.channels;
  const frames = data.length / (2 * channels);
  const samples = new Float32Array(frames);
  for (let i = 0; i < frames; i += 1) {
    let sum = 0;
    for (let c = 0; c < channels; c += 1) sum += data.readInt16LE((i * channels + c) * 2) / 32768;
    samples[i] = sum / channels;
  }
  return { samples, sampleRate: fmt.sampleRate, channels };
}

function writeWav(path, samples, sampleRate) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), 44 + i * 2);
  }
  writeFileSync(path, buf);
}

function sliceByMs(wav, ms, endMs) {
  const a = Math.max(0, Math.round((ms / 1000) * wav.sampleRate));
  const b = Math.min(wav.samples.length, Math.round((endMs / 1000) * wav.sampleRate));
  return wav.samples.subarray(a, b).slice();
}

function applyFade(samples, sampleRate, fadeMs = 6) {
  const n = Math.min(Math.floor((fadeMs / 1000) * sampleRate), Math.floor(samples.length / 2));
  for (let i = 0; i < n; i += 1) {
    const g = i / n;
    samples[i] *= g;
    samples[samples.length - 1 - i] *= g;
  }
  return samples;
}

function steadyWindow(samples, sampleRate, maxSeconds) {
  const max = Math.min(samples.length, Math.floor(maxSeconds * sampleRate));
  if (samples.length <= max) return samples.slice();
  const start = Math.min(Math.floor(samples.length * 0.25), samples.length - max);
  return samples.slice(start, start + max);
}

// Trim to a whole number of pitch periods so looping the sample is phase-continuous.
function trimToPeriods(samples, sampleRate, hz) {
  if (!hz || hz < 50) return samples;
  const period = sampleRate / hz;
  const count = Math.floor(samples.length / period);
  if (count < 4) return samples;
  return samples.slice(0, Math.round(count * period));
}

// Bank samples are stored at their playback levels. `gain` in the manifest is a
// relative runtime weight (1 = as stored), not a build-time normalize boost, so
// loudness stays predictable when samples are mixed into phrases and choirs.
function normalizeVowel(samples, { rms = VOWEL_RMS, peakCeiling = VOWEL_PEAK_CEILING } = {}) {
  let currentRms = 0;
  let currentPeak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    currentRms += samples[i] * samples[i];
    currentPeak = Math.max(currentPeak, Math.abs(samples[i]));
  }
  currentRms = Math.sqrt(currentRms / Math.max(1, samples.length));
  if (currentRms <= 1e-5 || currentPeak <= 1e-5) return { samples, gain: 1 };
  let scale = rms / currentRms;
  if (currentPeak * scale > peakCeiling) scale = peakCeiling / currentPeak;
  for (let i = 0; i < samples.length; i += 1) samples[i] *= scale;
  return { samples, gain: 1 };
}

function normalizeConsonant(samples, key) {
  const peak = CONSONANT_PEAKS[key] ?? 0.3;
  let currentPeak = 0;
  for (let i = 0; i < samples.length; i += 1) currentPeak = Math.max(currentPeak, Math.abs(samples[i]));
  if (currentPeak <= 1e-5) return { samples, gain: 1 };
  const scale = peak / currentPeak;
  for (let i = 0; i < samples.length; i += 1) samples[i] *= scale;
  return { samples, gain: 1 };
}

function renderScore(tag, notes, genc) {
  const score = {
    name: tag,
    bpm: 100,
    singer: SINGER,
    phonemizer: PHONEMIZER,
    notes
  };
  const scorePath = join(WORK, `${tag}-score.json`);
  const ustxPath = join(WORK, `${tag}.ustx`);
  const wavPath = join(WORK, `${tag}-raw.wav`);
  writeFileSync(scorePath, JSON.stringify(score, null, 2));

  console.log(`[${tag}] ustx`);
  run(["ustx", scorePath, "--out", ustxPath]);
  console.log(`[${tag}] phonemize`);
  const phonemeJson = JSON.parse(run(["phonemize", ustxPath, "--singer", SINGER]));
  if (!phonemeJson.ok) throw new Error(JSON.stringify(phonemeJson.error || phonemeJson));
  writeFileSync(join(WORK, `${tag}-phonemes.json`), JSON.stringify(phonemeJson, null, 2));

  const renderArgs = [
    "render", ustxPath, "--singer", SINGER,
    "--load-pitch", "none",
    "--steps", "20", "--steps-variance", "40", "--steps-pitch", "10",
    "--seed", "1",
    "--out", wavPath
  ];
  if (genc) renderArgs.push("--curve", `genc=${genc}`);
  console.log(`[${tag}] render (genc=${genc})`);
  const renderJson = JSON.parse(run(renderArgs));
  if (!renderJson.ok) throw new Error(JSON.stringify(renderJson.error || renderJson));
  writeFileSync(join(WORK, `${tag}-render.json`), JSON.stringify(renderJson, null, 2));

  const wav = readWav(wavPath);
  if (wav.sampleRate !== SAMPLE_RATE) throw new Error(`Unexpected sample rate ${wav.sampleRate}`);

  const byNote = new Map();
  for (const ph of phonemeJson.parts[0].phonemes) {
    if (!byNote.has(ph.note)) byNote.set(ph.note, []);
    byNote.get(ph.note).push(ph);
  }
  return { wav, byNote };
}

function firstPhoneme(byNote, index) {
  const phones = (byNote.get(index) || []).slice().sort((a, b) => a.index_in_note - b.index_in_note);
  if (!phones.length) throw new Error(`No phoneme for note ${index}`);
  return phones[0];
}

function buildVoice({ voice, genc, label, gender }) {
  if (!existsSync(CLI)) throw new Error(`OpenUtau.Cli not found at ${CLI}`);
  if (!existsSync(SINGER)) throw new Error(`CHIAKI singer not found at ${SINGER}`);
  mkdirSync(WORK, { recursive: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const pitches = PITCHES[voice] || PITCHES.female;

  // Vowels: every vowel at every pitch, each after a short rest so they separate.
  const vowelNotes = [];
  const vowelScore = [];
  for (const midi of pitches) {
    for (const key of VOWELS) {
      vowelScore.push({ rest: "1/8" });
      vowelScore.push([`x[${key}]`, midiToName(midi), "1/4"]);
      vowelNotes.push({ key, midi });
    }
  }
  vowelScore.push({ rest: "1/4" });

  // Consonants: rendered once, in CV context, at the reference pitch.
  const consScore = [];
  for (const key of CONSONANTS) {
    consScore.push({ rest: "1/4" });
    consScore.push([`x[${key} aa]`, "A3", "1/2"]);
  }
  consScore.push({ rest: "1/4" });

  const { wav: vowelWav, byNote: vowelNotesByIndex } = renderScore(`${voice}-vowels`, vowelScore, genc);
  const { wav: consWav, byNote: consByIndex } = renderScore(`${voice}-cons`, consScore, genc);

  const vowelChunks = [];
  for (let index = 0; index < vowelNotes.length; index += 1) {
    const { key, midi } = vowelNotes[index];
    const target = firstPhoneme(vowelNotesByIndex, index);
    const hz = midiToHz(midi);
    let samples = sliceByMs(vowelWav, target.ms, target.end_ms);
    samples = steadyWindow(samples, SAMPLE_RATE, VOWEL_SECONDS);
    samples = trimToPeriods(samples, SAMPLE_RATE, hz);
    // No fade: a whole number of periods makes the loop seam continuous.
    const { gain } = normalizeVowel(samples);
    vowelChunks.push({ key, midi, hz, gain, samples });
  }

  const consChunks = [];
  for (let index = 0; index < CONSONANTS.length; index += 1) {
    const key = CONSONANTS[index];
    const target = firstPhoneme(consByIndex, index);
    let samples = sliceByMs(consWav, target.ms, target.end_ms);
    samples = applyFade(samples, SAMPLE_RATE, 6);
    const { gain } = normalizeConsonant(samples, key);
    consChunks.push({ key, gain, samples });
  }

  const chunks = [];
  let cursor = 0;
  const vowelManifest = {};
  for (const chunk of vowelChunks) {
    if (!vowelManifest[chunk.key]) vowelManifest[chunk.key] = [];
    vowelManifest[chunk.key].push({
      offset: cursor,
      length: chunk.samples.length,
      midi: chunk.midi,
      hz: round(chunk.hz, 2),
      gain: round(chunk.gain)
    });
    chunks.push(chunk.samples);
    cursor += chunk.samples.length;
  }
  for (const list of Object.values(vowelManifest)) list.sort((a, b) => a.midi - b.midi);

  const unitManifest = {};
  for (const chunk of consChunks) {
    unitManifest[chunk.key] = {
      offset: cursor,
      length: chunk.samples.length,
      kind: "consonant",
      gain: round(chunk.gain),
      hz: null
    };
    chunks.push(chunk.samples);
    cursor += chunk.samples.length;
  }

  const total = new Float32Array(cursor);
  let write = 0;
  for (const chunk of chunks) {
    total.set(chunk, write);
    write += chunk.length;
  }

  const fileName = `chiaki-${voice}.wav`;
  writeWav(join(OUT_DIR, fileName), total, SAMPLE_RATE);
  console.log(
    `[${voice}] wrote ${fileName} (${(total.length / SAMPLE_RATE).toFixed(2)} s, ` +
    `${(total.length * 2 / 1024 / 1024).toFixed(2)} MiB; ${vowelChunks.length} vowel samples)`
  );

  return {
    label,
    gender,
    file: fileName,
    genc,
    sampleRate: SAMPLE_RATE,
    referenceMidi: REF_MIDI,
    referenceHz: REF_HZ,
    pitches,
    vowelSeconds: VOWEL_SECONDS,
    units: unitManifest,
    vowels: vowelManifest
  };
}

const args = process.argv.slice(2);
const all = args.includes("--all");
const voiceArg = (() => {
  const i = args.indexOf("--voice");
  return i >= 0 ? args[i + 1] : null;
})();
const gencArg = (() => {
  const i = args.indexOf("--genc");
  return i >= 0 ? Number(args[i + 1]) : 0;
})();

const voices = {};
if (all || voiceArg === "female" || !voiceArg) {
  voices.female = buildVoice({ voice: "female", genc: 0, label: "CHiAKi", gender: "female" });
}
if (all || voiceArg === "male") {
  voices.male = buildVoice({ voice: "male", genc: gencArg || 70, label: "CHiAKi (low)", gender: "male" });
}

const manifestPath = join(OUT_DIR, "manifest.json");
const existing = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : null;
const merged = existing && existing.voices ? { ...existing.voices, ...voices } : voices;

const manifest = {
  version: 2,
  engine: "CHiAKi (DiffSinger) v1.8",
  credit: "Vocal: CHiAKi (DiffSinger)",
  source: "https://chiaki.ch/en/character/chiaki",
  license: "CHiAKi terms: free for commercial use, embedding allowed, credit required; voicebank not redistributed. Bank is rendered audio only.",
  phonemizer: PHONEMIZER,
  sampleRate: SAMPLE_RATE,
  referenceMidi: REF_MIDI,
  referenceHz: REF_HZ,
  normalization: {
    vowelRms: VOWEL_RMS,
    vowelPeakCeiling: VOWEL_PEAK_CEILING,
    consonantPeaks: CONSONANT_PEAKS
  },
  vowels: VOWELS,
  consonants: CONSONANTS,
  voices: merged
};
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`wrote ${manifestPath}`);
