import { flatten, hasLeadVocal } from "./composer.js";
import { applyMix, buildMix } from "./effects.js";
import { Kit } from "./instruments.js";
import { getNeuralBank, loadNeuralBank } from "./neural-voice.js";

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

  const sampleRate = options.sampleRate || 44100;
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

  const fadeIn = 0.03;
  const fadeOut = Math.min(3, duration * 0.12);
  const gain = mix.master.gain;
  gain.cancelScheduledValues(0);
  gain.setValueAtTime(0.0001, 0);
  gain.linearRampToValueAtTime(level, fadeIn);
  gain.setValueAtTime(level, Math.max(fadeIn, duration - fadeOut));
  gain.linearRampToValueAtTime(0.0001, duration);

  const buffer = await ctx.startRendering();
  mix.dispose();
  if (options.normalize !== false && level >= 0.85) {
    peakNormalize(buffer, 0.891);
  }
  return buffer;
}

function peakNormalize(buffer, target) {
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) {
      const value = Math.abs(data[i]);
      if (value > peak) peak = value;
    }
  }
  if (peak <= 1e-4 || peak >= target) return;
  const gain = target / peak;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) data[i] *= gain;
  }
}
