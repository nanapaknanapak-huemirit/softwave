/**
 * Neural singing voice — local concatenative singer.
 *
 * The shipped bank (assets/audio/neural/) is one 44.1 kHz WAV per voice with
 * normalized sustained vowels at seven real pitches plus consonant samples,
 * rendered offline with CHiAKi (DiffSinger). The runtime plays the nearest
 * recorded pitch with a small resample so the natural timbre and formants are
 * kept; it does not run a model, clone a voice or touch the network.
 *
 * Browser-agnostic DSP except for `loadNeuralBank()`, so this module is directly
 * testable in Node.
 */

export const NEURAL_MANIFEST_URL = "assets/audio/neural/manifest.json";

const VOWEL_MAP = Object.freeze({ schwa: "ax" });
const CONSONANT_MAP = Object.freeze({ j: "jh", h: "hh", x: "k" });
const FALLBACK_VOWEL = "ax";
const MIN_CONSONANT_SECONDS = 0.022;
const MAX_CONSONANT_SECONDS = 0.32;
const MAX_PREROLL_SECONDS = 0.36;
const NOTE_GAIN = 1.35;
const CONSONANT_GAIN = 1.45;
const CODA_GAIN = 1.05;
const CONSONANT_DUCK = 0.38;
const CONSONANT_DUCK_FADE = 0.004;
const MIN_ONSET_WINDOW_SECONDS = 0.075;
const ONSET_WINDOW_RATIO = 0.38;

export const DOUBLE_VOICE = Object.freeze({
  detuneCents: 6,
  level: 0.34,
  humanizeMs: 9,
  delayMs: 22,
  seedShift: 31.7,
  breathScale: 1.1,
  vibratoScale: 0.94
});

const DOUBLE_HUMANIZE_SPREAD = Object.freeze([0, 2.4, -1.2, 1.5, -0.8, 0.6]);
const DOUBLE_DRIFT_SPREAD = Object.freeze([1.8, -1.4]);

export function mapVowel(key) {
  const value = String(key || "").toLowerCase();
  return VOWEL_MAP[value] || value;
}

export function mapConsonant(key) {
  const value = String(key || "").toLowerCase();
  return CONSONANT_MAP[value] || value;
}

export function bankVoiceForPlan(plan) {
  return plan?.formantType === "male" ? "male" : "female";
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (Number(midi) - 69) / 12);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function wrap(value, max) {
  if (max <= 0) return 0;
  let v = value % max;
  if (v < 0) v += max;
  return v;
}

function duckRange(buffer, startFrame, endFrame, gain, sampleRate) {
  const from = Math.max(0, Math.min(buffer.length, Math.floor(startFrame)));
  const to = Math.max(from, Math.min(buffer.length, Math.ceil(endFrame)));
  const span = to - from;
  if (span < 2 || gain >= 1) return;
  const fade = Math.max(1, Math.min(Math.floor(span / 2), Math.round(CONSONANT_DUCK_FADE * sampleRate)));
  for (let i = 0; i < span; i += 1) {
    const edge = Math.max(0, Math.min(1, i / fade, (span - 1 - i) / fade));
    buffer[from + i] *= 1 - edge * (1 - gain);
  }
}

function voiceFor(bank, voiceName) {
  return bank?.voices?.[voiceName] || null;
}

function sourceRateFor(bank, voice) {
  return Math.max(8000, Number(voice?.sampleRate) || Number(bank?.sampleRate) || 44100);
}

export function unitInfo(bank, voiceName, key, kind) {
  const voice = voiceFor(bank, voiceName);
  if (!voice) return null;
  if (kind === "vowel") {
    const list = voice.vowels?.[key];
    return Array.isArray(list) && list.length ? list[0] : null;
  }
  const unit = voice.units?.[key];
  if (!unit) return null;
  if (kind && unit.kind !== kind) return null;
  return unit;
}

function consonantUnit(bank, voiceName, key) {
  const voice = voiceFor(bank, voiceName);
  const unit = voice?.units?.[key];
  if (!unit || (unit.kind && unit.kind !== "consonant")) return null;
  const offset = Math.max(0, Number(unit.offset) || 0);
  const length = Math.max(0, Number(unit.length) || 0);
  if (!length || offset + length > voice.data.length) return null;
  return {
    samples: voice.data.subarray(offset, offset + length),
    unit
  };
}

/**
 * Pick the recorded vowel sample nearest `hz` for this vowel (falling back to
 * the schwa when a bank lacks the vowel). Returns the raw sample slice and the
 * unit's recorded pitch so the caller can resample against the source rate.
 */
export function nearestVowel(bank, voiceName, key, hz) {
  const voice = voiceFor(bank, voiceName);
  if (!voice?.vowels) return null;
  const pool = voice.vowels[key] || (key !== FALLBACK_VOWEL ? voice.vowels[FALLBACK_VOWEL] : null);
  if (!Array.isArray(pool) || !pool.length) return null;
  const target = Math.max(20, Number(hz) || Number(bank.referenceHz) || 220);
  let best = null;
  let bestDistance = Infinity;
  for (const unit of pool) {
    const offset = Math.max(0, Number(unit.offset) || 0);
    const length = Math.max(0, Number(unit.length) || 0);
    if (!length || offset + length > voice.data.length) continue;
    const unitHz = Number(unit.hz) || midiToHz(unit.midi ?? bank.referenceMidi ?? 57);
    const distance = Math.abs(12 * Math.log2(target / Math.max(1, unitHz)));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = unit;
    }
  }
  if (!best) return null;
  const offset = Math.max(0, Number(best.offset) || 0);
  const length = Math.max(0, Number(best.length) || 0);
  return {
    samples: voice.data.subarray(offset, offset + length),
    unit: best,
    sampleRate: sourceRateFor(bank, voice),
    hz: Number(best.hz) || midiToHz(best.midi ?? bank.referenceMidi ?? 57)
  };
}

const vowelRanges = new WeakMap();

function vowelRange(bank, voiceName) {
  const voice = voiceFor(bank, voiceName);
  if (!voice?.vowels) return null;
  let cache = vowelRanges.get(bank);
  if (!cache) {
    cache = new Map();
    vowelRanges.set(bank, cache);
  }
  if (cache.has(voiceName)) return cache.get(voiceName);
  let min = Infinity;
  let max = -Infinity;
  for (const list of Object.values(voice.vowels)) {
    if (!Array.isArray(list)) continue;
    for (const unit of list) {
      const midi = Number(unit.midi);
      if (!Number.isFinite(midi)) continue;
      min = Math.min(min, midi);
      max = Math.max(max, midi);
    }
  }
  const range = Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null;
  cache.set(voiceName, range);
  return range;
}

/**
 * Fold a target MIDI note into the bank's recorded register by octaves. The
 * 7-pitch bank covers a range with 4-semitone spacing; ±2 semitones of pitch
 * resampling is allowed at its edges, so notes stay on pitch without silently
 * hitting a resample clamp.
 */
export function foldMidiIntoBank(bank, voiceName, midi) {
  const value = Number(midi);
  if (!Number.isFinite(value)) return value;
  const range = vowelRange(bank, voiceName);
  if (!range) return value;
  const low = range.min - 2;
  const high = range.max + 2;
  let best = value;
  let bestDistance = Infinity;
  let bestShift = Infinity;
  for (let octave = -5; octave <= 5; octave += 1) {
    const candidate = value + octave * 12;
    const distance = candidate < low ? low - candidate : candidate > high ? candidate - high : 0;
    const shift = Math.abs(octave);
    if (distance < bestDistance - 1e-9 || (Math.abs(distance - bestDistance) <= 1e-9 && shift < bestShift)) {
      best = candidate;
      bestDistance = distance;
      bestShift = shift;
    }
  }
  return best;
}

/**
 * Play a recorded vowel sample at `hz` by resampling from the sample's own pitch.
 * The bank samples are trimmed to a whole number of periods, so wrapping the read
 * pointer for notes longer than the sample is phase-continuous. Read rate accounts
 * for bank-vs-output sample-rate differences, so the same recording sings at the
 * same pitch in a 44.1 kHz or 48 kHz context. Vibrato modulates the read rate;
 * breath adds filtered noise.
 */
export function synthesizeVowelSample(source, {
  sampleRate = 44100,
  hz,
  unitHz,
  duration,
  vibrato = 0,
  vibratoRate = 5.1,
  vibratoDelay = 0.14,
  breath = 0,
  seed = 0,
  startHz = 0,
  glideSeconds = 0.06,
  sourceSampleRate = sampleRate
}) {
  const len = source?.length || 0;
  const outRate = Math.max(1, Number(sampleRate) || 44100);
  const bankRate = Math.max(1, Number(sourceSampleRate) || outRate);
  const out = new Float32Array(Math.max(1, Math.round(Math.max(0, Number(duration) || 0) * outRate)));
  if (!len) return out;
  const sourceHz = Math.max(20, Number(unitHz) || 220);
  const targetHz = Math.max(20, Number(hz) || sourceHz);
  const baseIncrement = (targetHz / sourceHz) * (bankRate / outRate);
  const vibDepth = clamp(vibrato, 0, 1) * 0.25;
  const vibDelay = Math.max(0, Number(vibratoDelay) || 0);
  const vibRate = Math.max(0.5, Number(vibratoRate) || 5.1);
  const startTarget = Number(startHz) > 0 ? Math.max(20, Number(startHz)) : 0;
  const hasPortamento = startTarget > 0 && Math.abs(startTarget - targetHz) > 0.01;
  const glideTime = Math.max(0.01, Number(glideSeconds) || 0.06);
  const glideRatio = hasPortamento ? startTarget / targetHz : 1;
  const twoPi = Math.PI * 2;
  let noiseState = seed ? (Math.abs(Math.sin(seed * 12.9898)) * 43758.5453) % 1 : 0.1234567;
  const random = () => {
    noiseState = wrap(noiseState * 16807, 2147483647) / 2147483647;
    return noiseState * 2 - 1;
  };

  // Crossfade loop: fade the tail into the head over a whole number of source
  // periods, so both sides stay in phase and notes longer than the sample wrap
  // seamlessly. `pos` is in source-sample space; output frames advance it.
  const period = bankRate / sourceHz;
  const periods = Math.max(1, Math.round(0.02 * sourceHz));
  const fade = Math.min(Math.floor(len / 3), Math.round(periods * period));
  const loopLength = Math.max(1, len - fade);
  const read = (position) => {
    const i0 = Math.floor(position);
    const frac = position - i0;
    const s0 = source[i0 % len];
    const s1 = source[(i0 + 1) % len];
    return s0 + (s1 - s0) * frac;
  };

  let breathLp = 0;
  let pos = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / outRate;
    let increment = baseIncrement;
    if (hasPortamento && t < glideTime) {
      const u = clamp(t / glideTime, 0, 1);
      const eased = u * u * (3 - 2 * u);
      increment *= glideRatio + (1 - glideRatio) * eased;
    }
    if (vibDepth > 0 && t > vibDelay) {
      const since = t - vibDelay;
      const vib = Math.sin(twoPi * vibRate * since) * vibDepth * Math.min(1, since / 0.12);
      increment *= Math.pow(2, vib / 12);
    }
    let value;
    if (fade > 0 && pos >= loopLength) {
      const u = pos - loopLength;
      const mix = Math.min(1, u / fade);
      value = read(pos) * (1 - mix) + read(u) * mix;
    } else {
      value = read(pos);
    }
    if (breath > 0) {
      breathLp += (random() - breathLp) * 0.18;
      const breathEnv = Math.min(1, t / 0.04) * (0.85 + 0.15 * Math.exp(-t / 0.5));
      value += breathLp * clamp(breath, 0, 1) * 0.16 * breathEnv;
    }
    out[i] = value;
    pos += Math.max(0.001, increment);
    if (pos >= len) pos -= loopLength * Math.ceil((pos - len + 1) / loopLength);
  }
  return out;
}

function consonantSpanSeconds(sampleCount, sourceRate, style) {
  const natural = Number(sampleCount) / sourceRate;
  const scale = clamp(style?.consonantLength ?? 1, 0.5, 1.8) || 1;
  return clamp(natural * scale, MIN_CONSONANT_SECONDS, MAX_CONSONANT_SECONDS);
}

function collectConsonants(bank, voiceName, keys, sourceRate, style) {
  const entries = [];
  for (const raw of Array.isArray(keys) ? keys : []) {
    const mapped = mapConsonant(raw);
    const found = consonantUnit(bank, voiceName, mapped);
    if (!found) continue;
    entries.push({
      key: mapped,
      samples: found.samples,
      unit: found.unit,
      span: consonantSpanSeconds(found.samples.length, sourceRate, style)
    });
  }
  return entries;
}

/**
 * Add a short sample slice (a consonant) to an output buffer, resampling to the
 * output rate and fading both ends. `maxSeconds` is the desired playback length
 * in seconds; when omitted the whole sample plays at its natural speed.
 */
export function addSample(target, {
  source,
  start,
  gain = 1,
  rate = 1,
  maxLength = 0,
  sampleRate = 44100,
  sourceSampleRate = sampleRate,
  maxSeconds = 0,
  fadeIn = 0.003,
  fadeOut = 0.006
} = {}) {
  if (!source?.length) return;
  const outRate = Math.max(1, Number(sampleRate) || 44100);
  const bankRate = Math.max(1, Number(sourceSampleRate) || outRate);
  const frameStep = Number.isFinite(rate) && rate > 0 ? rate : 1;
  let span = source.length;
  if (maxSeconds > 0) span = Math.min(span, Math.round(maxSeconds * bankRate));
  if (maxLength > 0) span = Math.min(span, Math.round(maxLength));
  if (span < 2) return;
  const frames = Math.max(1, Math.round(span / (frameStep * (bankRate / outRate))));
  const fadeInFrames = Math.max(1, Math.min(Math.floor(frames / 2), Math.round(fadeIn * outRate)));
  const fadeOutFrames = Math.max(1, Math.min(Math.floor(frames / 2), Math.round(fadeOut * outRate)));
  for (let n = 0; n < frames; n += 1) {
    const index = Math.round(start) + n;
    if (index < 0 || index >= target.length) continue;
    const srcPos = n * frameStep * (bankRate / outRate);
    const i0 = Math.min(span - 1, Math.floor(srcPos));
    const i1 = Math.min(span - 1, i0 + 1);
    const frac = srcPos - Math.floor(srcPos);
    const sample = source[i0] * (1 - frac) + source[i1] * frac;
    const edge = Math.min(1, n / fadeInFrames, (frames - 1 - n) / fadeOutFrames);
    target[index] += sample * gain * Math.max(0, edge);
  }
}

/**
 * Synthesize one vocal phrase layer.
 *
 * Notes are scheduled on the beat grid with their vowel landing on the beat and
 * onset consonants pre-rolling before it. Returns a mono buffer whose start sits
 * `leadIn` seconds before `startBeat`, plus the timing metadata needed to align
 * it (AudioBufferSourceNode) to the transport.
 *
 * @param {object} bank decoded bank { sampleRate, referenceHz, voices: { name: { data, units, vowels, sampleRate } } }
 * @param {string} voiceName bank voice key ("female" | "male")
 * @param {Array} notes vocal notes (beat, dur, midi, vowel, glide, onset, coda, velocity, ...)
 * @param {object} options { sampleRate, secondsPerBeat, settings, style, plan, leadIn }
 * @returns {{data: Float32Array, leadIn: number, startBeat: number}}
 */
export function synthesizePhrase(bank, voiceName, notes, options = {}) {
  const sampleRate = Math.max(1, Number(options.sampleRate) || 44100);
  const spb = Math.max(0.01, Number(options.secondsPerBeat) || 0.5);
  const settings = options.settings || {};
  const style = options.style || {};
  const plan = options.plan || {};
  const voice = voiceFor(bank, voiceName);
  const baseLeadIn = Number.isFinite(Number(options.leadIn)) ? Math.max(0, Number(options.leadIn)) : 0.14;
  if (!voice || !Array.isArray(notes) || !notes.length) {
    return { data: new Float32Array(0), leadIn: Math.max(baseLeadIn, 0), startBeat: 0 };
  }
  if (!options._noDouble && options.double !== false && notes.some((note) => note.double)) {
    const dry = synthesizePhrase(bank, voiceName, notes, { ...options, _noDouble: true });
    const wetNotes = notes.map((note, index) => ({
      ...note,
      humanizeMs:
        (Number(note.humanizeMs) || 0) +
        DOUBLE_VOICE.humanizeMs +
        DOUBLE_HUMANIZE_SPREAD[index % DOUBLE_HUMANIZE_SPREAD.length],
      driftCents:
        (Number(note.driftCents) || 0) +
        DOUBLE_DRIFT_SPREAD[index % DOUBLE_DRIFT_SPREAD.length]
    }));
    const delayOption = Number(options.doubleDelayMs);
    const delayMs = Number.isFinite(delayOption) && delayOption >= 0 ? delayOption : DOUBLE_VOICE.delayMs;
    const wet = synthesizePhrase(bank, voiceName, wetNotes, {
      ...options,
      _noDouble: true,
      _seedShift: (Number(options._seedShift) || 0) + DOUBLE_VOICE.seedShift,
      plan: {
        ...plan,
        detune: (Number(plan.detune) || 0) + DOUBLE_VOICE.detuneCents,
        level: clamp(plan.level ?? 1, 0, 2) * DOUBLE_VOICE.level,
        breath:
          (Number.isFinite(Number(plan.breath)) ? Number(plan.breath) : 1) *
          DOUBLE_VOICE.breathScale,
        vibrato:
          (Number.isFinite(Number(plan.vibrato)) ? Number(plan.vibrato) : 1) *
          DOUBLE_VOICE.vibratoScale
      }
    });
    const delay = Math.round((delayMs / 1000) * sampleRate);
    const leadIn = Math.max(dry.leadIn, wet.leadIn);
    const dryShift = Math.round((leadIn - dry.leadIn) * sampleRate);
    const wetShift = Math.round((leadIn - wet.leadIn) * sampleRate) + delay;
    const length = Math.max(dryShift + dry.data.length, wetShift + wet.data.length, 1);
    const mixed = new Float32Array(length);
    for (let i = 0; i < dry.data.length; i += 1) mixed[dryShift + i] += dry.data[i];
    for (let i = 0; i < wet.data.length; i += 1) mixed[wetShift + i] += wet.data[i];
    let peak = 0;
    for (let i = 0; i < mixed.length; i += 1) peak = Math.max(peak, Math.abs(mixed[i]));
    if (peak > 0.98) {
      const scale = 0.98 / peak;
      for (let i = 0; i < mixed.length; i += 1) mixed[i] *= scale;
    }
    return { data: mixed, leadIn, startBeat: dry.startBeat };
  }
  const sourceRate = sourceRateFor(bank, voice);

  const prepared = notes.map((note, index) => {
    const onset = collectConsonants(bank, voiceName, note.onset, sourceRate, style);
    const coda = collectConsonants(bank, voiceName, note.coda, sourceRate, style);
    const previous = index > 0 ? notes[index - 1] : null;
    const interval =
      previous && previous.lineIndex === note.lineIndex
        ? Math.max(0, ((Number(note.beat) || 0) - (Number(previous.beat) || 0)) * spb)
        : Infinity;
    const onsetCap =
      interval === Infinity
        ? MAX_PREROLL_SECONDS
        : Math.min(
            MAX_PREROLL_SECONDS,
            Math.max(MIN_ONSET_WINDOW_SECONDS, interval * ONSET_WINDOW_RATIO)
          );
    let onsetSeconds = onset.reduce((sum, entry) => sum + entry.span, 0);
    if (onsetSeconds > onsetCap) {
      const scale = onsetCap / onsetSeconds;
      for (const entry of onset) entry.span *= scale;
      onsetSeconds = onsetCap;
    }
    return {
      note,
      beat: Number(note.beat) || 0,
      dur: Math.max(0.12, Number(note.dur) || 0.5),
      onset,
      coda,
      onsetSeconds
    };
  });

  const startBeat = prepared[0].beat;
  let endBeat = startBeat;
  let maxHumanizeMs = 0;
  let maxOnsetSeconds = 0;
  for (const entry of prepared) {
    endBeat = Math.max(endBeat, entry.beat + entry.dur);
    maxHumanizeMs = Math.max(maxHumanizeMs, Number(entry.note.humanizeMs) || 0);
    maxOnsetSeconds = Math.max(maxOnsetSeconds, entry.onsetSeconds);
  }
  const leadIn = Math.max(baseLeadIn, maxOnsetSeconds + 0.03);
  const totalSeconds = (endBeat - startBeat) * spb + leadIn + 0.25 + Math.max(0, maxHumanizeMs) / 1000;
  const buffer = new Float32Array(Math.max(1, Math.ceil(totalSeconds * sampleRate)));
  const positionOf = (beat, humanizeMs = 0) =>
    Math.round((leadIn + (beat - startBeat) * spb + (Number(humanizeMs) || 0) / 1000) * sampleRate);

  const octaveShift = Number(plan.octaveShift) || 0;
  const detuneCents = Number(plan.detune) || 0;
  const level = clamp(plan.level ?? 1, 0, 2) || 0;
  const diction = clamp(settings.diction ?? 0.75, 0, 1);
  const breath = clamp((settings.breath ?? 0.3) * (style.breath ?? 1) * (plan.breath ?? 1), 0, 1);
  const vibrato = clamp(
    (settings.vibrato ?? 0.35) * (style.vibratoDepth ?? 1) * (plan.vibrato ?? 1),
    0,
    1
  );
  const vibratoRate = Math.max(0.5, Number(style.vibratoRate) || 5.1);
  const consonantLevel =
    diction * (clamp(style.consonantGain ?? 1, 0.2, 2) || 1) * CONSONANT_GAIN;

  let prevHz = 0;
  let prevEnd = -Infinity;
  for (let n = 0; n < prepared.length; n += 1) {
    const { note, beat, dur, onset, coda } = prepared[n];
    const nextEntry = prepared[n + 1] || null;
    const nextGap = nextEntry ? nextEntry.beat - (beat + dur) : Infinity;
    const legatoNext =
      Boolean(nextEntry) &&
      nextEntry.note.lineIndex === note.lineIndex &&
      nextGap >= -0.05 &&
      nextGap <= 0.5;
    const phraseFinal = !nextEntry || nextEntry.note.lineIndex !== note.lineIndex || nextGap > 0.5;
    const velocity = clamp(note.velocity ?? 0.8, 0.1, 1) || 0.1;
    const targetMidi =
      (Number(note.midi) || 0) + octaveShift + (detuneCents + (Number(note.driftCents) || 0)) / 100;
    const midi = foldMidiIntoBank(bank, voiceName, targetMidi);
    const hz = midiToHz(midi);
    const vowelKey = mapVowel(note.vowel || "schwa");
    const sampled = nearestVowel(bank, voiceName, vowelKey, hz);
    if (!sampled) continue;

    const start = positionOf(beat, note.humanizeMs);
    const baseSeconds = dur * spb;
    const nextHasOnset = Boolean(nextEntry && nextEntry.onset.length);
    const tailSeconds = legatoNext ? Math.min(nextHasOnset ? 0.025 : 0.05, baseSeconds * 0.2) : 0;
    const length = Math.max(1, Math.round((baseSeconds + tailSeconds) * sampleRate));
    const noteSeconds = length / sampleRate;
    const vibratoDelay = Math.min(
      0.3 * clamp(style.vibratoDelay ?? 1, 0.5, 2),
      noteSeconds * 0.5
    );
    const seed = (n + 1) * 1.618 + midi * 0.01 + (Number(options._seedShift) || 0);
    const humanize = Math.abs(Math.sin((n + 1) * 12.9898 + midi * 0.37)) % 1;
    const noteVibratoRate = vibratoRate * (0.94 + 0.12 * humanize);
    const noteVibrato = clamp(
      vibrato * (0.84 + 0.16 * clamp(noteSeconds / 1.1, 0, 1)) +
        (phraseFinal ? vibrato * 0.06 : 0),
      0,
      1
    );
    const legatoGap = beat - prevEnd;
    const portamentoHz = n > 0 && prevHz > 0 && legatoGap >= -0.05 && legatoGap <= 0.5;
    const leapSemitones = portamentoHz ? Math.abs(12 * Math.log2(hz / prevHz)) : 0;
    const noteSamples = synthesizeVowelSample(sampled.samples, {
      sampleRate,
      sourceSampleRate: sampled.sampleRate,
      hz,
      unitHz: sampled.hz,
      duration: noteSeconds,
      vibrato: noteVibrato,
      vibratoRate: noteVibratoRate,
      vibratoDelay: phraseFinal ? vibratoDelay * 0.85 : vibratoDelay,
      breath,
      seed,
      startHz: portamentoHz ? prevHz : 0,
      glideSeconds: Math.min(0.09, 0.05 + leapSemitones * 0.004)
    });
    prevHz = hz;
    prevEnd = beat + dur;

    // Diphthong / guide glide: replace the tail's vowel with a crossfade into
    // the target vowel. Replacing inside the note buffer (rather than stacking
    // a second signal on top) keeps the tail level constant.
    const glideKey = mapVowel(note.glide || "");
    if (glideKey && glideKey !== vowelKey) {
      const sampledGlide = nearestVowel(bank, voiceName, glideKey, hz);
      if (sampledGlide && noteSamples.length > 1) {
        const fraction = clamp(0.35 + 0.07 * (clamp(style.glide ?? 1, 0.5, 2) || 1), 0.35, 0.5);
        const tail = Math.min(noteSamples.length, Math.max(1, Math.round(noteSamples.length * fraction)));
        const tailStart = noteSamples.length - tail;
        const glideSamples = synthesizeVowelSample(sampledGlide.samples, {
          sampleRate,
          sourceSampleRate: sampledGlide.sampleRate,
          hz,
          unitHz: sampledGlide.hz,
          duration: tail / sampleRate,
          vibrato: noteVibrato,
          vibratoRate: noteVibratoRate,
          vibratoDelay: Math.min(vibratoDelay, (tail / sampleRate) * 0.5),
          breath,
          seed: seed + 7
        });
        const count = Math.min(tail, glideSamples.length);
        for (let i = 0; i < count; i += 1) {
          const mix = count > 1 ? i / (count - 1) : 1;
          noteSamples[tailStart + i] =
            noteSamples[tailStart + i] * (1 - mix) + glideSamples[i] * mix;
        }
      }
    }

    const durationSeconds = noteSamples.length / sampleRate;
    const attackScale = portamentoHz ? 0.4 : 1;
    const attack = Math.max(
      0.003,
      Math.min(0.035 * (style.attack ?? 1) * attackScale, durationSeconds * 0.3)
    );
    const release = Math.max(
      0.008,
      Math.min((legatoNext ? 0.035 : 0.06) * (style.release ?? 1), durationSeconds * 0.4)
    );
    const attackFrames = Math.max(1, Math.min(noteSamples.length, Math.round(attack * sampleRate)));
    const releaseFrames = Math.max(1, Math.min(noteSamples.length, Math.round(release * sampleRate)));
    const phraseGain = phraseFinal
      ? 1.06
      : 0.95 + 0.06 * (n / Math.max(1, prepared.length - 1));
    const stressGain = note.stress ? 1.07 : 1;
    const noteGain = NOTE_GAIN * level * velocity * phraseGain * stressGain;
    for (let i = 0; i < noteSamples.length; i += 1) {
      const index = start + i;
      if (index < 0 || index >= buffer.length) continue;
      let envelope = noteGain;
      if (i < attackFrames) envelope *= i / attackFrames;
      const progress = noteSamples.length > 1 ? i / (noteSamples.length - 1) : 0;
      envelope *= 1 - 0.06 * progress + 0.025 * Math.sin(Math.PI * progress);
      if (i > noteSamples.length - 1 - releaseFrames) {
        envelope *= Math.max(0, (noteSamples.length - 1 - i) / releaseFrames);
      }
      buffer[index] += noteSamples[i] * envelope;
    }

    // Onset consonants pre-roll before the beat with the last consonant next to
    // the vowel. The previous vowel is ducked under that window so the sampled
    // consonants read as speech instead of blurring into the sustained vowel.
    if (diction > 0 && onset.length) {
      let onsetFrames = 0;
      for (const entry of onset) onsetFrames += Math.max(1, Math.round(entry.span * sampleRate));
      duckRange(buffer, start - onsetFrames, start, CONSONANT_DUCK, sampleRate);
      let cursor = start;
      for (let ci = onset.length - 1; ci >= 0; ci -= 1) {
        const entry = onset[ci];
        const frames = Math.max(1, Math.round(entry.span * sampleRate));
        cursor -= frames;
        addSample(buffer, {
          source: entry.samples,
          start: cursor,
          gain: consonantLevel * level * velocity * (entry.unit.gain ?? 1),
          sourceSampleRate: sourceRate,
          sampleRate,
          maxSeconds: entry.span
        });
      }
    }

    // Coda consonants sit at the end of the note, truncated if the note is too
    // short to hold the full cluster.
    if (diction > 0 && coda.length) {
      let cursor = start + noteSamples.length;
      for (let ci = coda.length - 1; ci >= 0; ci -= 1) {
        const entry = coda[ci];
        const available = (cursor - start) / sampleRate;
        if (available < MIN_CONSONANT_SECONDS) break;
        const span = Math.min(entry.span, available);
        const frames = Math.max(1, Math.round(span * sampleRate));
        cursor -= frames;
        addSample(buffer, {
          source: entry.samples,
          start: cursor,
          gain: consonantLevel * level * velocity * CODA_GAIN * (entry.unit.gain ?? 1),
          sourceSampleRate: sourceRate,
          sampleRate,
          maxSeconds: span,
          fadeOut: 0.012
        });
      }
    }
  }

  let peak = 0;
  for (let i = 0; i < buffer.length; i += 1) peak = Math.max(peak, Math.abs(buffer[i]));
  if (peak > 0.98) {
    const scale = 0.98 / peak;
    for (let i = 0; i < buffer.length; i += 1) buffer[i] *= scale;
  }
  return { data: buffer, leadIn, startBeat };
}

// --- Browser bank loading -------------------------------------------------

let bank = null;
let bankPromise = null;
let bankFailure = null;

function validateVoiceUnits(voice, dataLength, name) {
  const check = (unit, label) => {
    const offset = Number(unit?.offset);
    const length = Number(unit?.length);
    if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 1 || offset + length > dataLength) {
      throw new Error(`Neural bank "${name}" has an out-of-range ${label} sample.`);
    }
  };
  if (!voice || typeof voice !== "object") throw new Error(`Neural bank "${name}" is missing from the manifest.`);
  if (!voice.vowels || !voice.units) throw new Error(`Neural bank "${name}" has no vowel or consonant table.`);
  for (const [key, list] of Object.entries(voice.vowels || {})) {
    if (!Array.isArray(list)) throw new Error(`Neural bank "${name}" vowel "${key}" is invalid.`);
    for (const unit of list) check(unit, `vowel ${key}`);
  }
  for (const [key, unit] of Object.entries(voice.units || {})) check(unit, `consonant ${key}`);
}

export function getNeuralBank() {
  return bank;
}

export function neuralBankError() {
  return bankFailure;
}

/**
 * Fetch and decode the local neural bank once. Decoding always uses an
 * OfflineAudioContext at the manifest's native rate (44.1 kHz), independent of
 * the live/export context, so manifest offsets and sample pitches stay valid at
 * 44.1 or 48 kHz. Failures are cached unless `{ retry: true }` is passed.
 */
export async function loadNeuralBank(baseUrl = "", options = {}) {
  if (bank) return bank;
  if (bankFailure && !options.retry) throw bankFailure;
  if (bankPromise) return bankPromise;
  bankPromise = (async () => {
    try {
      const base = baseUrl || new URL("./", document.baseURI).href;
      const manifestUrl = new URL(NEURAL_MANIFEST_URL, base).href;
      const manifestResponse = await fetch(manifestUrl);
      if (!manifestResponse.ok) throw new Error(`Neural voice manifest failed (${manifestResponse.status})`);
      const manifest = await manifestResponse.json();
      const manifestRate = Math.max(8000, Number(manifest.sampleRate) || 44100);
      const Decoder = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      if (typeof Decoder !== "function") throw new Error("Audio decoding is not available in this browser.");
      const decoder = new Decoder(1, 1, manifestRate);
      const voices = {};
      for (const [name, voice] of Object.entries(manifest.voices || {})) {
        const file = String(voice?.file || "");
        if (!/^[A-Za-z0-9._-]+$/.test(file) || !file.endsWith(".wav")) {
          throw new Error(`Neural bank "${name}" has an invalid local file name.`);
        }
        const url = new URL(`assets/audio/neural/${file}`, base).href;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Neural voice bank failed: ${file} (${response.status})`);
        const bytes = await response.arrayBuffer();
        const decoded = await decoder.decodeAudioData(bytes);
        if (!decoded || decoded.numberOfChannels < 1) throw new Error(`Neural voice bank is empty: ${file}`);
        if (Math.abs(decoded.sampleRate - manifestRate) > 1) {
          throw new Error(`Neural voice bank sample rate mismatch: ${file}`);
        }
        const data = decoded.getChannelData(0);
        validateVoiceUnits(voice, data.length, name);
        voices[name] = {
          data,
          sampleRate: decoded.sampleRate,
          units: voice.units,
          vowels: voice.vowels
        };
      }
      if (!Object.keys(voices).length) throw new Error("Neural voice manifest has no voices.");
      bank = {
        version: manifest.version,
        sampleRate: manifestRate,
        referenceHz: Number(manifest.referenceHz) || 220,
        referenceMidi: Number(manifest.referenceMidi) || 57,
        manifest,
        voices
      };
      bankFailure = null;
      return bank;
    } catch (error) {
      bankFailure = error;
      throw error;
    } finally {
      bankPromise = null;
    }
  })();
  return bankPromise;
}

export function resetNeuralBank() {
  bank = null;
  bankPromise = null;
  bankFailure = null;
}
