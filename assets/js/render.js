import { flatten, hasLeadVocal } from "./composer.js";
import { MASTER_CEILING, applyMix, buildMix } from "./effects.js";
import { Kit } from "./instruments.js";
import { getNeuralBank, loadNeuralBank } from "./neural-voice.js";

export { MASTER_CEILING };

const DEFAULT_RATE = 44100;
const SILENCE_FLOOR = 1e-4;

function bufferRate(buffer, sampleRate) {
  return Math.max(1, Number(sampleRate) || Number(buffer?.sampleRate) || DEFAULT_RATE);
}

function eachChannel(buffer, visit) {
  const channels = Math.max(0, Number(buffer?.numberOfChannels) || 0);
  if (!channels || typeof buffer?.getChannelData !== "function") return;
  for (let channel = 0; channel < channels; channel += 1) {
    const data = buffer.getChannelData(channel);
    if (data?.length) visit(data);
  }
}

export function sanitizeBuffer(buffer) {
  eachChannel(buffer, (data) => {
    for (let i = 0; i < data.length; i += 1) {
      if (!Number.isFinite(data[i])) data[i] = 0;
    }
  });
  return buffer;
}

export function applyMasterFades(buffer, options = {}) {
  const rate = bufferRate(buffer, options.sampleRate);
  const fadeInFramesMax = Math.max(0, Math.round((Number(options.fadeIn) || 0) * rate));
  const fadeOutFramesMax = Math.max(0, Math.round((Number(options.fadeOut) || 0) * rate));
  eachChannel(buffer, (data) => {
    const length = data.length;
    const fadeInFrames = Math.min(length, fadeInFramesMax);
    const fadeOutFrames = Math.min(length, fadeOutFramesMax);
    if (fadeInFrames > 0) {
      if (fadeInFrames === 1) {
        data[0] = 0;
      } else {
        for (let i = 0; i < fadeInFrames; i += 1) {
          const progress = i / (fadeInFrames - 1);
          const gain = 0.5 - 0.5 * Math.cos(Math.PI * progress);
          data[i] = gain === 0 ? 0 : data[i] * gain;
        }
      }
    }
    if (fadeOutFrames > 0) {
      if (fadeOutFrames === 1) {
        data[length - 1] = 0;
      } else {
        const start = length - fadeOutFrames;
        for (let i = 0; i < fadeOutFrames; i += 1) {
          const progress = i / (fadeOutFrames - 1);
          const gain = 0.5 + 0.5 * Math.cos(Math.PI * progress);
          data[start + i] = gain === 0 ? 0 : data[start + i] * gain;
        }
      }
    }
  });
  return buffer;
}

export function peakNormalize(buffer, target = MASTER_CEILING, options = {}) {
  const ceiling = Math.max(SILENCE_FLOOR, Number(target) || MASTER_CEILING);
  const allowBoost = options.allowBoost !== false;
  const floor = Math.max(0, Number(options.silenceFloor) || SILENCE_FLOOR);
  let peak = 0;
  eachChannel(buffer, (data) => {
    for (let i = 0; i < data.length; i += 1) {
      const value = Number.isFinite(data[i]) ? Math.abs(data[i]) : 0;
      if (value > peak) peak = value;
    }
  });
  if (peak <= floor) return 1;
  if (peak < ceiling && !allowBoost) return 1;
  if (Math.abs(peak / ceiling - 1) <= 1e-6) return 1;
  const gain = ceiling / peak;
  eachChannel(buffer, (data) => {
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Number.isFinite(data[i]) ? data[i] * gain : 0;
    }
  });
  return gain;
}

export function finalizeBuffer(buffer, options = {}) {
  const rate = bufferRate(buffer, options.sampleRate);
  sanitizeBuffer(buffer);
  applyMasterFades(buffer, {
    sampleRate: rate,
    fadeIn: options.fadeIn,
    fadeOut: options.fadeOut
  });
  if (options.normalize !== false) {
    peakNormalize(buffer, options.target ?? MASTER_CEILING, {
      allowBoost: options.allowBoost !== false
    });
  }
  return buffer;
}

export async function renderArrangement(arrangement, options = {}) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) throw new Error("Offline audio rendering is not available in this browser.");
  if (!getNeuralBank() && typeof document !== "undefined" && typeof fetch === "function") {
    try {
      await loadNeuralBank();
    } catch (error) {
      console.warn("Neural voice bank unavailable; rendering with the formant fallback.", error);
    }
  }

  const sampleRate = options.sampleRate || DEFAULT_RATE;
  const reverbSeconds = Number(arrangement.preset?.reverb?.seconds);
  const tail =
    options.tail ?? Math.min(7, Math.max(3, (Number.isFinite(reverbSeconds) ? reverbSeconds : 2.5) + 1));
  const level = Number.isFinite(options.master) ? Math.min(1, Math.max(0, options.master)) : 0.85;
  const songDuration = arrangement.duration ?? arrangement.totalBeats * arrangement.secondsPerBeat;
  const duration = songDuration + tail;
  const ctx = new Offline(2, Math.ceil(duration * sampleRate), sampleRate);
  const mix = buildMix(ctx, arrangement.preset);
  applyMix(arrangement.mix, mix.parts, {
    immediate: true,
    vocalFocus: hasLeadVocal(arrangement)
  });
  const kit = new Kit(
    ctx,
    arrangement.preset,
    arrangement.secondsPerBeat,
    arrangement.voice,
    arrangement.presets,
    arrangement.vocalPhrases
  );
  const registry = [];
  const start = 0.2;

  const beatToSeconds = arrangement.beatToSeconds
    ? (beat) => arrangement.beatToSeconds(beat)
    : (beat) => beat * arrangement.secondsPerBeat;
  for (const event of flatten(arrangement)) {
    const time = start + beatToSeconds(event.beat);
    kit.play(event, time, mix.parts[event.part], registry);
  }

  const gain = mix.master.gain;
  gain.cancelScheduledValues(0);
  gain.setValueAtTime(level, 0);

  const buffer = await ctx.startRendering();
  mix.dispose();
  const fadeIn = 0.03;
  const fadeOut = Math.min(3, duration * 0.12);
  finalizeBuffer(buffer, {
    sampleRate,
    fadeIn,
    fadeOut,
    normalize: options.normalize !== false && level >= 0.85,
    target: MASTER_CEILING
  });
  return buffer;
}
