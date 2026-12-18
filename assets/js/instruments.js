import { clamp, midiToFreq } from "./util.js";
import { bankVoiceForPlan, getNeuralBank, synthesizePhrase } from "./neural-voice.js";
import {
  blendPlan,
  choirPlan,
  consonantProfile,
  formantsFor,
  normalizeVoiceSettings,
  vocalStyleFor,
  voiceProfile
} from "./voice.js";

const VOICE_MAKEUP = 8;
const CONSONANT_GAIN_BOOST = 1.7;
const MIN_CONSONANT_SECONDS = 0.022;
const VOCAL_ONSET_LEAD = 0.048;
const VOCAL_VOWEL_ATTACK = 0.032;

export function vocalOnsetLead(onsetBudget, gapSeconds = Infinity) {
  const budget = Math.max(0, Number(onsetBudget) || 0);
  const gap = Number.isFinite(gapSeconds) ? Math.max(0, gapSeconds) : Infinity;
  const lead = Math.min(VOCAL_ONSET_LEAD, budget * 0.6, Math.max(0, gap - 0.012));
  return Math.max(0, lead);
}

const SONORANT_FORMANTS = {
  m: [[250, 1, 7], [1000, 0.35, 9], [2300, 0.1, 10]],
  n: [[250, 1, 7], [1500, 0.35, 9], [2500, 0.1, 10]],
  ng: [[250, 1, 7], [2000, 0.3, 9], [2700, 0.08, 10]],
  l: [[380, 1, 7], [1050, 0.5, 9], [2900, 0.2, 10]],
  r: [[440, 1, 7], [1150, 0.5, 9], [1550, 0.45, 9]],
  w: [[300, 1, 7], [650, 0.5, 9], [2200, 0.12, 10]],
  y: [[280, 1, 7], [2250, 0.5, 9], [3000, 0.12, 10]]
};

function makePanner(ctx, value) {
  if (typeof ctx.createStereoPanner !== "function") return null;
  const panner = ctx.createStereoPanner();
  panner.pan.value = clamp(value, -1, 1);
  return panner;
}

function applyAmp(param, time, peak, env, hold, options = {}) {
  const attack = Math.max(0.005, env.attack ?? 0.01);
  const decay = Math.max(0.005, env.decay ?? 0.1);
  const sustain = clamp(env.sustain ?? 0.6, 0.0001, 1);
  const release = Math.max(0.01, env.release ?? 0.2);
  const sustainLevel = Math.max(0.0001, peak * sustain);
  const sustainStart = time + attack + decay;
  const holdEnd = time + Math.max(hold, attack + decay);
  if (options.legato) {
    param.setValueAtTime(Math.max(0.0001, sustainLevel * 0.9), time);
    param.linearRampToValueAtTime(sustainLevel, time + Math.min(attack, 0.012));
  } else {
    param.setValueAtTime(0.0001, time);
    param.linearRampToValueAtTime(Math.max(0.0001, peak), time + attack);
    param.linearRampToValueAtTime(sustainLevel, sustainStart);
  }
  param.setValueAtTime(sustainLevel, holdEnd);
  param.exponentialRampToValueAtTime(0.0001, holdEnd + release);
  return holdEnd + release;
}

export function articulationPlan(diction, legato, hold, planLevel = 1, style = null, wordStart = false) {
  const d = clamp(Number(diction) || 0, 0, 1);
  const window = Math.max(0.08, Number(hold) || 0);
  const articulation = clamp(Number(style?.articulation) || 1, 0.4, 2);
  const emphasis = wordStart ? 1.18 : 1;
  const base = clamp(d * (legato ? 0.85 : 1.1) * articulation * emphasis, 0, 1);
  const layer = clamp(Number(planLevel) || 1, 0, 1);
  const onsetScale = clamp(Number(style?.onsetBudget) || 1, 0.4, 2) * (wordStart ? 1.15 : 1);
  const codaScale = clamp(Number(style?.codaBudget) || 1, 0.4, 2);
  return {
    level: clamp(base * layer, 0, 1),
    onsetBudget: Math.min(window * (legato ? 0.28 : 0.45), legato ? 0.12 : 0.22) * onsetScale,
    codaBudget: Math.min(window * 0.3, 0.18) * codaScale
  };
}

export function consonantPeak(profileGain, level, velocity, gainScale = 1) {
  const gain = Number(profileGain) || 0;
  const l = clamp(Number(level) || 0, 0, 1);
  const v = clamp(Number(velocity) || 0.7, 0.05, 1);
  const s = clamp(Number(gainScale) || 1, 0.3, 2.5);
  return clamp(gain * l * v * CONSONANT_GAIN_BOOST * s, 0.0001, 1);
}

export { MIN_CONSONANT_SECONDS };

function finish(registry, sources, nodes) {
  for (const source of sources) {
    registry.push(source);
    source.addEventListener(
      "ended",
      () => {
        const index = registry.indexOf(source);
        if (index >= 0) registry.splice(index, 1);
        try {
          source.disconnect();
        } catch {
          /* already detached */
        }
      },
      { once: true }
    );
  }
  const last = sources[sources.length - 1];
  if (last) {
    last.addEventListener(
      "ended",
      () => {
        for (const node of nodes) {
          try {
            node.disconnect();
          } catch {
            /* already detached */
          }
        }
      },
      { once: true }
    );
  }
}

function makeNoiseBuffer(ctx) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * 2));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 0x9e3779b9;
  for (let i = 0; i < length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = (state / 4294967296) * 2 - 1;
  }
  return buffer;
}

const glottalWaves = new WeakMap();

function glottalWave(ctx) {
  const cached = glottalWaves.get(ctx);
  if (cached) return cached;
  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let harmonic = 1; harmonic <= harmonics; harmonic += 1) {
    const rolloff = Math.pow(harmonic, 1.18);
    imag[harmonic] = (harmonic === 1 ? 1 : 0.88) / rolloff;
  }
  const wave = ctx.createPeriodicWave(real, imag);
  glottalWaves.set(ctx, wave);
  return wave;
}

function vocalFundamental(note, plan) {
  return midiToFreq(note.midi) * Math.pow(2, (plan.octaveShift || 0) / 12);
}

function neuralVoiceFor(plan) {
  const bank = getNeuralBank();
  const voice = bankVoiceForPlan(plan);
  return bank?.voices?.[voice]?.data?.length ? { bank, voice } : null;
}

const NEURAL_LEAD_IN = 0.14;

export class Kit {
  constructor(ctx, preset, secondsPerBeat, voice = {}, presets = null, phrases = null) {
    this.ctx = ctx;
    this.preset = preset;
    this.presets = presets || { [preset.id]: preset };
    this.secondsPerBeat = secondsPerBeat;
    this.voice = normalizeVoiceSettings(voice);
    this.noiseBuffer = makeNoiseBuffer(ctx);
    this.phrases = phrases || {};
    this.activePhrases = new Map();
  }

  resetPhrases() {
    this.activePhrases.clear();
  }

  phraseFor(event) {
    const id = event?.phraseId;
    return id ? this.phrases[id] || null : null;
  }

  voicePlans() {
    if (this.voice.voice === "choir") return choirPlan(this.voice.choirSize);
    if (this.voice.voice === "blend") return blendPlan();
    return [voiceProfile(this.voice.voice)];
  }

  presetFor(event) {
    const id = event?.genreId;
    if (id && this.presets && this.presets[id]) return this.presets[id];
    return this.preset;
  }

  styleFor(event) {
    return vocalStyleFor(this.presetFor(event));
  }

  spbFor(event) {
    const value = Number(event?.secondsPerBeat);
    return Number.isFinite(value) && value > 0 ? value : this.secondsPerBeat;
  }

  scheduleNeuralBuffer(data, sampleRate, startTime, destination, registry, plan = {}, isBlend = false) {
    const ctx = this.ctx;
    if (!data?.length || !destination || !sampleRate) return false;
    const duration = data.length / sampleRate;
    const when = Math.max(0, Number(ctx.currentTime) || 0, Number(startTime) || 0);
    const offset = Math.max(0, when - startTime);
    if (offset >= duration - 0.001) return false;
    const buffer = ctx.createBuffer(1, data.length, sampleRate);
    if (typeof buffer.copyToChannel === "function") buffer.copyToChannel(data, 0);
    else buffer.getChannelData(0).set(data);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const nodes = [];
    let output = source;
    if (isBlend) {
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.setValueAtTime(5200, when);
      tone.Q.setValueAtTime(0.7, when);
      output.connect(tone);
      output = tone;
      nodes.push(tone);
    }
    if (typeof ctx.createStereoPanner === "function" && plan.pan != null) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(Number(plan.pan) || 0, -1, 1), when);
      output.connect(panner);
      panner.connect(destination);
      nodes.push(panner);
    } else {
      output.connect(destination);
    }
    source.start(when, offset);
    finish(registry, [source], nodes);
    return true;
  }

  play(event, time, destination, registry = []) {
    if (!destination) return;
    switch (event.part) {
      case "pad":
        return this.pad(event, time, destination, registry);
      case "chords":
        return this.chord(event, time, destination, registry);
      case "bass":
        return this.bass(event, time, destination, registry);
      case "arp":
        return this.pluck(event, time, destination, registry);
      case "melody":
        return this.lead(event, time, destination, registry);
      case "vocals":
      case "harmony":
        return this.vocal(event, time, destination, registry);
      case "drums":
        return this.drum(event.type, time, event.velocity, destination, registry);
      default:
        return undefined;
    }
  }

  pad(event, time, destination, registry) {
    const ctx = this.ctx;
    const params = this.presetFor(event).pad;
    const freq = midiToFreq(event.midi);
    const hold = Math.max(0.15, event.dur * this.spbFor(event));
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(params.cutoff, time);
    filter.Q.setValueAtTime(0.7, time);

    const gain = ctx.createGain();
    const sources = [];
    const nodes = [filter, gain];
    const width = clamp((Number(this.presetFor(event).width) || 1) * 0.6, 0, 0.95);
    const pans = [-width, 0, width];
    [-params.detune, 0, params.detune].forEach((detune, index) => {
      const osc = ctx.createOscillator();
      osc.type = params.wave;
      osc.frequency.setValueAtTime(freq, time);
      osc.detune.setValueAtTime(detune, time);
      const panner = makePanner(ctx, pans[index]);
      if (panner) {
        osc.connect(panner);
        panner.connect(filter);
        nodes.push(panner);
      } else {
        osc.connect(filter);
      }
      osc.start(time);
      sources.push(osc);
    });

    filter.connect(gain);
    gain.connect(destination);
    const peak = clamp(event.velocity * params.level * 0.42, 0.0001, 1);
    const end = applyAmp(gain.gain, time, peak, params, hold);
    for (const osc of sources) osc.stop(end + 0.02);
    finish(registry, sources, nodes);
  }

  chord(event, time, destination, registry) {
    const ctx = this.ctx;
    const params = this.presetFor(event).pad;
    const freq = midiToFreq(event.midi);
    const start = time + Math.max(0, Number(event.strum) || 0) * this.spbFor(event);
    const hold = Math.max(0.14, event.dur * this.spbFor(event));
    const detune = params.detune * 0.45;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.max(500, Math.min(3800, params.cutoff * 1.25)), start);
    filter.Q.setValueAtTime(0.65, start);

    const gain = ctx.createGain();
    const sources = [];
    const nodes = [filter, gain];
    const width = clamp((Number(this.presetFor(event).width) || 1) * 0.52, 0, 0.92);
    [-detune, detune].forEach((offset, index) => {
      const osc = ctx.createOscillator();
      osc.type = params.wave;
      osc.frequency.setValueAtTime(freq, start);
      osc.detune.setValueAtTime(offset, start);
      const panner = makePanner(ctx, index === 0 ? -width : width);
      if (panner) {
        osc.connect(panner);
        panner.connect(filter);
        nodes.push(panner);
      } else {
        osc.connect(filter);
      }
      osc.start(start);
      sources.push(osc);
    });

    filter.connect(gain);
    gain.connect(destination);
    const env = { attack: 0.012, decay: 0.24, sustain: 0.38, release: 0.36 };
    const peak = clamp(event.velocity * params.level * 0.52, 0.0001, 1);
    const end = applyAmp(gain.gain, start, peak, env, hold);
    for (const osc of sources) osc.stop(end + 0.02);
    finish(registry, sources, nodes);
  }

  bass(event, time, destination, registry) {
    const ctx = this.ctx;
    const params = this.presetFor(event).bass;
    const freq = midiToFreq(event.midi);
    const hold = Math.max(0.08, event.dur * this.spbFor(event));

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(params.cutoff, time);
    filter.Q.setValueAtTime(0.9, time);

    const gain = ctx.createGain();
    const sources = [];

    const body = ctx.createOscillator();
    body.type = params.wave;
    body.frequency.setValueAtTime(freq, time);
    body.connect(filter);
    body.start(time);
    sources.push(body);

    const sub = ctx.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(freq, time);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.5, time);
    sub.connect(subGain);
    subGain.connect(filter);
    sub.start(time);
    sources.push(sub);

    filter.connect(gain);
    gain.connect(destination);
    const peak = clamp(event.velocity * params.level * 0.72, 0.0001, 1);
    const end = applyAmp(gain.gain, time, peak, params, hold);
    for (const osc of sources) osc.stop(end + 0.02);
    finish(registry, sources, [filter, gain, subGain]);
  }

  pluck(event, time, destination, registry) {
    const ctx = this.ctx;
    const params = this.presetFor(event).arp;
    const freq = midiToFreq(event.midi);
    const hold = Math.max(0.06, event.dur * this.spbFor(event));

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.max(180, params.cutoff * 1.8), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(160, params.cutoff), time + 0.18);
    filter.Q.setValueAtTime(1.2, time);

    const gain = ctx.createGain();
    const sources = [];

    const osc = ctx.createOscillator();
    osc.type = params.wave;
    osc.frequency.setValueAtTime(freq, time);
    osc.connect(filter);
    osc.start(time);
    sources.push(osc);

    filter.connect(gain);
    gain.connect(destination);
    const peak = clamp(event.velocity * params.level * 0.9, 0.0001, 1);
    const env = { attack: 0.006, decay: 0.16, sustain: 0.12, release: 0.22 };
    const end = applyAmp(gain.gain, time, peak, env, hold);
    osc.stop(end + 0.02);
    finish(registry, sources, [filter, gain]);
  }

  lead(event, time, destination, registry) {
    const ctx = this.ctx;
    const params = this.presetFor(event).lead;
    const freq = midiToFreq(event.midi);
    const hold = Math.max(0.1, event.dur * this.spbFor(event));

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.max(220, params.cutoff * 1.2), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(180, params.cutoff * 0.8), time + 0.3);
    filter.Q.setValueAtTime(1, time);

    const gain = ctx.createGain();
    const sources = [];

    const osc = ctx.createOscillator();
    osc.type = params.wave;
    osc.frequency.setValueAtTime(freq, time);
    osc.connect(filter);
    osc.start(time);
    sources.push(osc);

    let lfo = null;
    let lfoGain = null;
    if (hold > 0.35) {
      lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(5.2, time);
      lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(6, time);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start(time);
      sources.push(lfo);
    }

    filter.connect(gain);
    gain.connect(destination);
    const peak = clamp(event.velocity * params.level * 0.85, 0.0001, 1);
    const end = applyAmp(gain.gain, time, peak, params, hold);
    osc.stop(end + 0.02);
    if (lfo) lfo.stop(end + 0.02);
    finish(registry, sources, [filter, gain, lfoGain].filter(Boolean));
  }

  vocal(event, time, destination, registry) {
    if (!destination || this.voice.voice === "none") return;
    const phrase = this.phraseFor(event);
    if (phrase) {
      this.vocalPhrase(phrase, event, time, destination, registry);
      return;
    }
    const hold = Math.max(0.16, Number(event.dur) * this.spbFor(event));
    const vowel = event.vowel || "schwa";
    const isBlend = this.voice.voice === "blend";
    const plans = this.voicePlans();
    const start = time + clamp(Number(event.humanizeMs) || 0, -12, 12) / 1000;
    for (let index = 0; index < plans.length; index += 1) {
      this.renderVoice(
        event,
        start,
        destination,
        registry,
        this.voice,
        plans[index],
        index,
        hold,
        vowel,
        isBlend
      );
    }
  }

  vocalPhrase(phrase, event, time, destination, registry) {
    if (!destination || this.voice.voice === "none" || !phrase?.notes?.length) return;
    if (this.activePhrases.has(phrase.id)) return;
    const currentBeat = Math.max(phrase.startBeat, Number(event.beat) || phrase.startBeat);
    const notes = phrase.notes.filter((note) => note.beat >= currentBeat - 1e-6);
    if (!notes.length) return;
    this.activePhrases.set(phrase.id, time);
    const isBlend = this.voice.voice === "blend";
    const plans = this.voicePlans();
    for (let index = 0; index < plans.length; index += 1) {
      this.renderPhraseLayer(
        notes,
        currentBeat,
        time,
        destination,
        registry,
        plans[index],
        index,
        isBlend,
        this.spbFor(event)
      );
    }
  }

  renderPhraseLayer(
    notes,
    currentBeat,
    timeBase,
    destination,
    registry,
    plan,
    index,
    isBlend,
    secondsPerBeat = this.secondsPerBeat
  ) {
    const ctx = this.ctx;
    const spb = secondsPerBeat || this.secondsPerBeat;
    const settings = this.voice;
    const first = notes[0];
    const last = notes[notes.length - 1];
    const humanize = (note) => clamp(Number(note.humanizeMs) || 0, -12, 12) / 1000;
    const noteTime = (note) =>
      timeBase + (note.beat - currentBeat) * spb + humanize(note) + (plan.delay || 0);
    const start = noteTime(first);
    const end = noteTime(last) + Math.max(0.08, Number(last.dur) * spb);
    const duration = Math.max(0.12, end - start);
    const level = plan.level ?? 1;
    const diction = clamp(settings.diction ?? 0.6, 0, 1);
    const isBlendLayer = isBlend;
    const style = this.styleFor(first);
    const neural = neuralVoiceFor(plan);
    if (neural) {
      const phrase = synthesizePhrase(neural.bank, neural.voice, notes, {
        sampleRate: ctx.sampleRate,
        secondsPerBeat: spb,
        settings,
        style,
        plan,
        leadIn: NEURAL_LEAD_IN
      });
      if (
        this.scheduleNeuralBuffer(
          phrase.data,
          ctx.sampleRate,
          start - phrase.leadIn,
          destination,
          registry,
          plan,
          isBlendLayer
        )
      ) {
        return;
      }
    }

    const gain = ctx.createGain();
    const makeup = ctx.createGain();
    makeup.gain.setValueAtTime(VOICE_MAKEUP, start);
    const sum = ctx.createGain();
    sum.gain.setValueAtTime(0.7, start);
    const articulation = ctx.createGain();
    articulation.gain.setValueAtTime(1, start);
    articulation.connect(makeup);
    const sources = [];
    const nodes = [sum, gain, makeup, articulation];
    if (isBlendLayer) {
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.setValueAtTime(5500, start);
      tone.Q.setValueAtTime(0.6, start);
      gain.connect(tone);
      tone.connect(makeup);
      nodes.push(tone);
    } else {
      gain.connect(makeup);
    }

    if (typeof ctx.createStereoPanner === "function" && plan.pan) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(plan.pan, -1, 1), start);
      makeup.connect(panner);
      panner.connect(destination);
      nodes.push(panner);
    } else {
      makeup.connect(destination);
    }

    const schedulePitch = (param, shift = 0) => {
      const firstFreq = midiToFreq(first.midi) * Math.pow(2, shift / 12);
      param.setValueAtTime(firstFreq * Math.pow(2, -18 / 1200), start);
      param.exponentialRampToValueAtTime(firstFreq, start + Math.min(0.06, 0.04 * style.attack));
      for (let noteIndex = 1; noteIndex < notes.length; noteIndex += 1) {
        const note = notes[noteIndex];
        const previous = notes[noteIndex - 1];
        const at = noteTime(note);
        const previousAt = noteTime(previous);
        const gapBeats = note.beat - (previous.beat + previous.dur);
        const legato = gapBeats <= 0.35;
        const frequency = midiToFreq(note.midi) * Math.pow(2, shift / 12);
        if (legato) {
          const maxSlide = Math.max(0.008, at - previousAt - 0.002);
          const slide = Math.min(
            clamp(0.05 + Math.max(0, gapBeats) * spb, 0.03, 0.09) * style.glide,
            maxSlide
          );
          param.setValueAtTime(
            midiToFreq(previous.midi) * Math.pow(2, shift / 12),
            at - slide
          );
          param.exponentialRampToValueAtTime(frequency, at);
        } else {
          param.setValueAtTime(frequency, at);
        }
      }
    };

    const osc = ctx.createOscillator();
    if (isBlendLayer) {
      osc.type = "triangle";
    } else {
      osc.setPeriodicWave(glottalWave(ctx));
    }
    schedulePitch(osc.frequency, plan.octaveShift || 0);
    osc.detune.setValueAtTime((plan.detune || 0) + clamp(Number(first.driftCents) || 0, -5, 5), start);
    for (let noteIndex = 1; noteIndex < notes.length; noteIndex += 1) {
      const note = notes[noteIndex];
      osc.detune.setValueAtTime(
        (plan.detune || 0) + clamp(Number(note.driftCents) || 0, -5, 5),
        noteTime(note)
      );
    }
    const sourceGain = ctx.createGain();
    sourceGain.gain.setValueAtTime(isBlendLayer ? 0.38 : 0.55, start);
    osc.connect(sourceGain);
    sourceGain.connect(sum);
    osc.start(start);
    sources.push(osc);
    nodes.push(sourceGain);

    if (isBlendLayer) {
      const shimmer = ctx.createOscillator();
      shimmer.type = "sawtooth";
      schedulePitch(shimmer.frequency, plan.octaveShift || 0);
      shimmer.detune.setValueAtTime(
        (plan.detune || 0) - 7 + clamp(Number(first.driftCents) || 0, -5, 5),
        start
      );
      for (let noteIndex = 1; noteIndex < notes.length; noteIndex += 1) {
        const note = notes[noteIndex];
        shimmer.detune.setValueAtTime(
          (plan.detune || 0) - 7 + clamp(Number(note.driftCents) || 0, -5, 5),
          noteTime(note)
        );
      }
      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.22, start);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(sum);
      shimmer.start(start);
      sources.push(shimmer);
      nodes.push(shimmerGain);
    }

    const body = ctx.createOscillator();
    body.type = "sine";
    schedulePitch(body.frequency, plan.octaveShift || 0);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.18, start);
    body.connect(bodyGain);
    bodyGain.connect(sum);
    body.start(start);
    sources.push(body);
    nodes.push(bodyGain);

    const formants = formantsFor(
      first.vowel || "schwa",
      plan.formantType || "female",
      style.formantScale,
      vocalFundamental(first, plan)
    );
    for (let formantIndex = 0; formantIndex < formants.length; formantIndex += 1) {
      const formant = formants[formantIndex];
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(formant.frequency, start);
      filter.Q.setValueAtTime(formant.q, start);
      const formantGain = ctx.createGain();
      formantGain.gain.setValueAtTime(formant.gain, start);
      sum.connect(filter);
      filter.connect(formantGain);
      formantGain.connect(gain);
      nodes.push(filter, formantGain);
      for (let noteIndex = 0; noteIndex < notes.length; noteIndex += 1) {
        const note = notes[noteIndex];
        const previous = notes[noteIndex - 1];
        const at = noteTime(note);
        const noteStart = noteIndex === 0 ? start : at;
        const next = notes[noteIndex + 1];
        const noteEnd = next ? noteTime(next) : at + Math.max(0.08, Number(note.dur) * spb);
        const currentFormants = formantsFor(
          note.vowel || "schwa",
          plan.formantType || "female",
          style.formantScale,
          vocalFundamental(note, plan)
        );
        const to = currentFormants[formantIndex] || formant;
        if (noteIndex > 0) {
          const previousAt = noteTime(previous);
          const gapBeats = note.beat - (previous.beat + previous.dur);
          const legato = gapBeats <= 0.35;
          if (legato) {
            const previousFormants = formantsFor(
              previous.glide || previous.vowel || "schwa",
              plan.formantType || "female",
              style.formantScale,
              vocalFundamental(previous, plan)
            );
            const from = previousFormants[formantIndex] || formant;
            const maxSlide = Math.max(0.008, at - previousAt - 0.002);
            const slide = Math.min(
              clamp(0.02 + Math.max(0, gapBeats) * spb * 0.5, 0.015, 0.045) * style.glide,
              maxSlide
            );
            filter.frequency.setValueAtTime(from.frequency, at - slide);
            filter.frequency.linearRampToValueAtTime(to.frequency, at);
            formantGain.gain.setValueAtTime(from.gain, at - slide);
            formantGain.gain.linearRampToValueAtTime(to.gain, at);
          } else {
            filter.frequency.setValueAtTime(to.frequency, at);
            formantGain.gain.setValueAtTime(to.gain, at);
          }
        }
        if (note.glide) {
          const glideFormants = formantsFor(
            note.glide,
            plan.formantType || "female",
            style.formantScale,
            vocalFundamental(note, plan)
          );
          const glideTarget = glideFormants[formantIndex] || to;
          const span = Math.max(0.06, noteEnd - noteStart);
          const glideStart = noteStart + span * 0.4;
          const glideEnd = noteStart + span * 0.82;
          filter.frequency.setValueAtTime(to.frequency, glideStart);
          filter.frequency.linearRampToValueAtTime(glideTarget.frequency, glideEnd);
          formantGain.gain.setValueAtTime(to.gain, glideStart);
          formantGain.gain.linearRampToValueAtTime(glideTarget.gain, glideEnd);
        }
      }
    }

    const breath = clamp(settings.breath * (plan.breath ?? 1) * style.breath, 0, 1);
    if (breath > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1500, start);
      filter.Q.setValueAtTime(0.7, start);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(breath * 0.08, start);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(gain);
      noise.start(start);
      sources.push(noise);
      nodes.push(filter, noiseGain);
    }

    if (settings.vibrato > 0 && duration > 0.22) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(style.vibratoRate + index * 0.17, start);
      const lfoGain = ctx.createGain();
      const depth =
        (3 + settings.vibrato * 14) *
        style.vibratoDepth *
        (settings.voice === "choir" ? 0.7 : 1);
      lfoGain.gain.setValueAtTime(0, start);
      const vibratoOnset = Math.min(0.4 * style.vibratoDelay, duration * 0.6);
      lfoGain.gain.linearRampToValueAtTime(depth, start + vibratoOnset);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start(start);
      sources.push(lfo);
      nodes.push(lfoGain);
    }

    if (diction > 0) {
      for (let noteIndex = 0; noteIndex < notes.length; noteIndex += 1) {
        const note = notes[noteIndex];
        const previous = notes[noteIndex - 1];
        const at = noteTime(note);
        const hold = Math.max(
          0.08,
          Math.min(Number(note.dur) || 0.5, noteIndex + 1 < notes.length ? notes[noteIndex + 1].beat - note.beat : Number(note.dur) || 0.5) * spb
        );
        const legato =
          Boolean(previous) && note.beat - (previous.beat + previous.dur) <= 0.35;
        const { level: consonantLevel, onsetBudget, codaBudget } = articulationPlan(
          diction,
          legato,
          hold,
          level,
          style,
          Boolean(note.wordStart)
        );
        const onsetKeys = Array.isArray(note.onset) ? note.onset : [];
        const codaKeys = Array.isArray(note.coda) ? note.coda : [];
        const frequency = midiToFreq(note.midi) * Math.pow(2, (plan.octaveShift || 0) / 12);
        if (onsetKeys.length) {
          const previousAt = previous ? noteTime(previous) : -Infinity;
          const lead = vocalOnsetLead(onsetBudget, at - previousAt);
          const step = Math.max(0.012, onsetBudget / onsetKeys.length);
          let cursor = at - lead;
          for (const key of onsetKeys) {
            const profile = consonantProfile(key, plan.formantType || "female");
            const consonantDuration = Math.min(
              Math.max(profile.duration * style.consonantLength, MIN_CONSONANT_SECONDS),
              Math.max(MIN_CONSONANT_SECONDS, onsetBudget - (cursor - (at - lead)))
            );
            this.consonant(key, cursor, consonantDuration, articulation, registry, {
              frequency,
              formantType: plan.formantType,
              level: consonantLevel,
              velocity: note.velocity,
              targetVowel: note.vowel,
              glideToVowel: true,
              style
            });
            cursor += Math.min(consonantDuration * 0.85, step);
          }
        }
        if (codaKeys.length) {
          const step = Math.max(0.012, codaBudget / codaKeys.length);
          let cursor = Math.max(at, at + hold - codaBudget);
          for (const key of codaKeys) {
            const profile = consonantProfile(key, plan.formantType || "female");
            const consonantDuration = Math.min(
              Math.max(profile.duration * style.consonantLength, MIN_CONSONANT_SECONDS),
              Math.max(MIN_CONSONANT_SECONDS, codaBudget)
            );
            this.consonant(key, cursor, consonantDuration, articulation, registry, {
              frequency,
              formantType: plan.formantType,
              level: consonantLevel,
              velocity: note.velocity,
              style
            });
            cursor += Math.min(consonantDuration * 0.85, step);
          }
        }
      }
    }

    const averageVelocity =
      notes.reduce((total, note) => total + (note.velocity || 0.7), 0) / notes.length;
    const peak = clamp(averageVelocity * level * 0.32, 0.0001, 1);
    const notePeak = (note) =>
      clamp(
        peak * clamp(1 + ((note.velocity || 0.7) - averageVelocity) * 0.9, 0.72, 1.25),
        0.0001,
        1
      );
    const attack = (isBlendLayer ? 0.028 : VOCAL_VOWEL_ATTACK) * style.attack;
    const release = (isBlendLayer ? 0.3 : 0.22) * style.release;
    const sustain = clamp((isBlendLayer ? 0.66 : 0.72) * style.sustain, 0.2, 1);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(notePeak(first), start + attack);
    for (let noteIndex = 1; noteIndex < notes.length; noteIndex += 1) {
      const note = notes[noteIndex];
      const previous = notes[noteIndex - 1];
      const at = noteTime(note);
      const previousEnd = noteTime(previous) + Math.max(0.08, Number(previous.dur) * spb);
      const gapBeats = note.beat - (previous.beat + previous.dur);
      if (gapBeats > 0.35) {
        const dipEnd = Math.min(at - 0.02, previousEnd + Math.max(0.02, Math.min(0.08, (at - previousEnd) * 0.5)));
        gain.gain.setValueAtTime(Math.max(0.0001, notePeak(previous) * 0.25), previousEnd);
        gain.gain.linearRampToValueAtTime(0.0001, dipEnd);
        gain.gain.setValueAtTime(0.0001, Math.max(dipEnd, at - 0.02));
        gain.gain.linearRampToValueAtTime(notePeak(note), at);
      } else {
        const wordBoundary = Boolean(note.wordStart);
        const dip = clamp((wordBoundary ? 0.34 : 0.68) * clamp(style.dip, 0.6, 1.1), 0.18, 0.92);
        gain.gain.linearRampToValueAtTime(
          Math.max(0.0001, notePeak(previous) * dip),
          Math.max(start + attack, at - 0.016)
        );
        gain.gain.linearRampToValueAtTime(notePeak(note), at + 0.004);
      }
    }
    const releaseStart = Math.max(start + attack, end - 0.02, noteTime(last) + 0.02);
    gain.gain.setValueAtTime(notePeak(last) * sustain, releaseStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, end + release);
    const stopAt = end + release + 0.05;
    for (const source of sources) source.stop(stopAt);
    finish(registry, sources, nodes);
  }

  renderVoice(event, time, destination, registry, settings, plan, index, hold, vowel, isBlend = false) {
    const ctx = this.ctx;
    const start = time + (plan.delay || 0);
    const legato = Boolean(event.legato) && Number.isFinite(event.prevMidi);
    const style = this.styleFor(event);
    const neural = neuralVoiceFor(plan);
    if (neural) {
      const eventSpb = this.spbFor(event);
      const phrase = synthesizePhrase(
        neural.bank,
        neural.voice,
        [
          {
            beat: 0,
            dur: Math.max(0.12, hold / eventSpb),
            midi: event.midi,
            vowel,
            glide: event.glide,
            onset: event.onset,
            coda: event.coda,
            velocity: event.velocity,
            humanizeMs: 0,
            driftCents: event.driftCents,
            wordStart: event.wordStart
          }
        ],
        {
          sampleRate: ctx.sampleRate,
          secondsPerBeat: eventSpb,
          settings,
          style,
          plan,
          leadIn: NEURAL_LEAD_IN
        }
      );
      if (
        this.scheduleNeuralBuffer(
          phrase.data,
          ctx.sampleRate,
          start - phrase.leadIn,
          destination,
          registry,
          plan,
          isBlend
        )
      ) {
        return;
      }
    }
    const slide = legato
      ? clamp(0.05 + (Number(event.gapBeats) || 0) * this.spbFor(event), 0.03, 0.09) * style.glide
      : 0;
    const frequency = midiToFreq(event.midi) * Math.pow(2, (plan.octaveShift || 0) / 12);
    const previousFrequency = legato
      ? midiToFreq(event.prevMidi) * Math.pow(2, (plan.octaveShift || 0) / 12)
      : frequency;
    const formants = formantsFor(
      vowel,
      plan.formantType || "female",
      style.formantScale,
      frequency
    );
    const previousFormants =
      legato && event.prevVowel
        ? formantsFor(
            event.prevVowel,
            plan.formantType || "female",
            style.formantScale,
            previousFrequency
          )
        : null;
    const drift = clamp(Number(event.driftCents) || 0, -5, 5);
    const level = plan.level ?? 1;
    const diction = clamp(settings.diction ?? 0.6, 0, 1);
    const onsetKeys = Array.isArray(event.onset) ? event.onset : [];
    const codaKeys = Array.isArray(event.coda) ? event.coda : [];
    const transition = diction > 0 && onsetKeys.length ? Math.min(0.045, hold * 0.25) : 0;

    const gain = ctx.createGain();
    const makeup = ctx.createGain();
    makeup.gain.setValueAtTime(VOICE_MAKEUP, start);
    const sum = ctx.createGain();
    sum.gain.setValueAtTime(0.7, start);
    const articulation = ctx.createGain();
    articulation.gain.setValueAtTime(1, start);
    articulation.connect(makeup);
    const sources = [];
    const nodes = [sum, gain, makeup, articulation];
    if (isBlend) {
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.setValueAtTime(5500, start);
      tone.Q.setValueAtTime(0.6, start);
      gain.connect(tone);
      tone.connect(makeup);
      nodes.push(tone);
    } else {
      gain.connect(makeup);
    }

    if (typeof ctx.createStereoPanner === "function" && plan.pan) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(plan.pan, -1, 1), start);
      makeup.connect(panner);
      panner.connect(destination);
      nodes.push(panner);
    } else {
      makeup.connect(destination);
    }

    const osc = ctx.createOscillator();
    if (isBlend) {
      osc.type = "triangle";
    } else {
      osc.setPeriodicWave(glottalWave(ctx));
    }
    if (legato) {
      osc.frequency.setValueAtTime(previousFrequency, start);
      osc.frequency.exponentialRampToValueAtTime(frequency, start + slide);
    } else {
      osc.frequency.setValueAtTime(frequency * Math.pow(2, -18 / 1200), start);
      osc.frequency.exponentialRampToValueAtTime(
        frequency,
        start + Math.min(0.06, 0.04 * style.attack)
      );
    }
    osc.detune.setValueAtTime((plan.detune || 0) + drift, start);
    const sourceGain = ctx.createGain();
    sourceGain.gain.setValueAtTime(isBlend ? 0.38 : 0.55, start);
    osc.connect(sourceGain);
    sourceGain.connect(sum);
    osc.start(start);
    sources.push(osc);
    nodes.push(sourceGain);

    if (isBlend) {
      const shimmer = ctx.createOscillator();
      shimmer.type = "sawtooth";
      if (legato) {
        shimmer.frequency.setValueAtTime(previousFrequency, start);
        shimmer.frequency.exponentialRampToValueAtTime(frequency, start + slide);
      } else {
        shimmer.frequency.setValueAtTime(frequency * Math.pow(2, -18 / 1200), start);
        shimmer.frequency.exponentialRampToValueAtTime(
          frequency,
          start + Math.min(0.06, 0.04 * style.attack)
        );
      }
      shimmer.detune.setValueAtTime((plan.detune || 0) - 7 + drift, start);
      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.22, start);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(sum);
      shimmer.start(start);
      sources.push(shimmer);
      nodes.push(shimmerGain);
    }

    const body = ctx.createOscillator();
    body.type = "sine";
    if (legato) {
      body.frequency.setValueAtTime(previousFrequency, start);
      body.frequency.exponentialRampToValueAtTime(frequency, start + slide);
    } else {
      body.frequency.setValueAtTime(frequency * Math.pow(2, -18 / 1200), start);
      body.frequency.exponentialRampToValueAtTime(
        frequency,
        start + Math.min(0.06, 0.04 * style.attack)
      );
    }
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.18, start);
    body.connect(bodyGain);
    bodyGain.connect(sum);
    body.start(start);
    sources.push(body);
    nodes.push(bodyGain);

    for (let formantIndex = 0; formantIndex < formants.length; formantIndex += 1) {
      const formant = formants[formantIndex];
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      if (previousFormants && previousFormants[formantIndex]) {
        filter.frequency.setValueAtTime(previousFormants[formantIndex].frequency, start);
        filter.frequency.linearRampToValueAtTime(formant.frequency, start + slide);
      } else {
        filter.frequency.setValueAtTime(formant.frequency * (transition ? 0.94 : 1), start);
        if (transition) filter.frequency.linearRampToValueAtTime(formant.frequency, start + transition);
      }
      filter.Q.setValueAtTime(formant.q, start);
      const formantGain = ctx.createGain();
      formantGain.gain.setValueAtTime(formant.gain, start);
      sum.connect(filter);
      filter.connect(formantGain);
      formantGain.connect(gain);
      nodes.push(filter, formantGain);
      if (event.glide) {
        const glideFormants = formantsFor(
          event.glide,
          plan.formantType || "female",
          style.formantScale,
          frequency
        );
        const target = glideFormants[formantIndex] || formant;
        const span = Math.max(0.06, hold);
        filter.frequency.setValueAtTime(formant.frequency, start + span * 0.45);
        filter.frequency.linearRampToValueAtTime(target.frequency, start + span * 0.85);
      }
    }

    const breath = clamp(settings.breath * (plan.breath ?? 1) * style.breath, 0, 1);
    if (breath > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1500, start);
      filter.Q.setValueAtTime(0.7, start);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(breath * 0.08, start);
      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(gain);
      noise.start(start);
      sources.push(noise);
      nodes.push(filter, noiseGain);
    }

    if (settings.vibrato > 0 && hold > 0.22) {
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(style.vibratoRate + index * 0.17, start);
      const lfoGain = ctx.createGain();
      const depth =
        (3 + settings.vibrato * 14) *
        style.vibratoDepth *
        (settings.voice === "choir" ? 0.7 : 1);
      lfoGain.gain.setValueAtTime(0, start);
      const vibratoOnset = Math.min(0.4 * style.vibratoDelay, hold * 0.6);
      lfoGain.gain.linearRampToValueAtTime(depth, start + vibratoOnset);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      lfo.start(start);
      sources.push(lfo);
      nodes.push(lfoGain);
    }

    if (diction > 0) {
      const { level: consonantLevel, onsetBudget, codaBudget } = articulationPlan(
        diction,
        legato,
        hold,
        level,
        style,
        Boolean(event.wordStart)
      );
      if (onsetKeys.length) {
        const gap = legato ? Math.max(0, (Number(event.gapBeats) || 0) * this.spbFor(event)) : Infinity;
        const lead = vocalOnsetLead(onsetBudget, gap);
        const step = Math.max(0.012, onsetBudget / onsetKeys.length);
        let cursor = start - lead;
        for (const key of onsetKeys) {
          const profile = consonantProfile(key, plan.formantType || "female");
          const duration = Math.min(
            Math.max(profile.duration * style.consonantLength, MIN_CONSONANT_SECONDS),
            Math.max(MIN_CONSONANT_SECONDS, onsetBudget - (cursor - (start - lead)))
          );
          this.consonant(key, cursor, duration, articulation, registry, {
            frequency,
            formantType: plan.formantType,
            level: consonantLevel,
            velocity: event.velocity,
            targetVowel: event.vowel,
            glideToVowel: true,
            style
          });
          cursor += Math.min(duration * 0.85, step);
        }
      }
      if (codaKeys.length) {
        const step = Math.max(0.012, codaBudget / codaKeys.length);
        let cursor = Math.max(start, start + hold - codaBudget);
        for (const key of codaKeys) {
          const profile = consonantProfile(key, plan.formantType || "female");
          const duration = Math.min(
            Math.max(profile.duration * style.consonantLength, MIN_CONSONANT_SECONDS),
            Math.max(MIN_CONSONANT_SECONDS, codaBudget)
          );
          this.consonant(key, cursor, duration, articulation, registry, {
            frequency,
            formantType: plan.formantType,
            level: consonantLevel,
            velocity: event.velocity,
            style
          });
          cursor += Math.min(duration * 0.85, step);
        }
      }
    }

    const env = isBlend
      ? {
          attack: 0.03 * style.attack,
          decay: 0.16,
          sustain: clamp(0.66 * style.sustain, 0.2, 1),
          release: 0.3 * style.release
        }
      : {
          attack: (legato ? 0.008 : VOCAL_VOWEL_ATTACK) * style.attack,
          decay: legato ? 0.05 : 0.12,
          sustain: clamp(0.72 * style.sustain, 0.2, 1),
          release: 0.22 * style.release
        };
    const peak = clamp((event.velocity || 0.7) * level * 0.32, 0.0001, 1);
    const end = applyAmp(gain.gain, start, peak, env, hold, { legato });
    for (const source of sources) source.stop(end + 0.03);
    finish(registry, sources, nodes);
  }

  sonorant(key, time, duration, destination, registry, options = {}) {
    const ctx = this.ctx;
    const style = options.style || null;
    const profile = consonantProfile(key, options.formantType || "female");
    const glideKey = key === "w" || key === "y";
    const peak = Math.max(
      0.0001,
      consonantPeak(profile.gain, options.level, options.velocity, style?.consonantGain) *
        (glideKey ? 0.72 : 0.9)
    );
    const frequency = Math.max(55, Number(options.frequency) || 140);
    const scale = clamp(Number(style?.formantScale) || 1, 0.6, 1.6);
    const targetFormants =
      options.glideToVowel && options.targetVowel
        ? formantsFor(
            options.targetVowel,
            options.formantType || "female",
            scale,
            frequency
          )
        : null;
    const glideSpan = Math.max(0.02, Math.min(duration * 0.9, 0.065));
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(frequency, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.008);
    const sustainEnd = Math.max(time + 0.012, time + duration - 0.012);
    gain.gain.setValueAtTime(peak, sustainEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    const nodes = [gain];
    const profileFormants = SONORANT_FORMANTS[key];
    for (let formantIndex = 0; formantIndex < profileFormants.length; formantIndex += 1) {
      const [center, amplitude, q] = profileFormants[formantIndex];
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(center * scale, time);
      const target = targetFormants && targetFormants[formantIndex];
      if (target) {
        filter.frequency.linearRampToValueAtTime(target.frequency, time + glideSpan);
      }
      filter.Q.setValueAtTime(q, time);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(amplitude, time);
      osc.connect(filter);
      filter.connect(amp);
      amp.connect(gain);
      nodes.push(filter, amp);
    }
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + duration + 0.01);
    finish(registry, [osc], nodes);
  }

  consonant(key, time, duration, destination, registry, options = {}) {
    const ctx = this.ctx;
    const style = options.style || null;
    if (SONORANT_FORMANTS[key]) {
      return this.sonorant(key, time, duration, destination, registry, options);
    }
    const profile = consonantProfile(key, options.formantType || "female");
    const peak = consonantPeak(profile.gain, options.level, options.velocity, style?.consonantGain);
    const center = profile.center * clamp(Number(style?.formantScale) || 1, 0.6, 1.6);
    const attack = profile.kind === "plosive" ? 0.002 : 0.006;
    const release = profile.kind === "plosive" ? 0.018 : Math.min(0.05, duration * 0.6);
    const sustainEnd = Math.max(time + attack, time + duration - release);

    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(center, time);
    filter.Q.setValueAtTime(profile.q, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    gain.gain.setValueAtTime(peak, sustainEnd);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    source.start(time);
    source.stop(time + duration + 0.01);

    const sources = [source];
    const nodes = [filter, gain];
    if (profile.voiced) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(Number(options.frequency) || 140, time);
      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(peak * 0.35, time);
      osc.connect(oscGain);
      oscGain.connect(gain);
      osc.start(time);
      osc.stop(time + duration + 0.01);
      sources.push(osc);
      nodes.push(oscGain);
    }
    finish(registry, sources, nodes);
  }

  drum(type, time, velocity, destination, registry) {
    const level = clamp(velocity, 0.05, 1);
    switch (type) {
      case "kick":
        return this.kick(time, level, destination, registry);
      case "snare":
        return this.snare(time, level, destination, registry);
      case "hat":
        return this.hat(time, level, destination, registry);
      case "clap":
        return this.clap(time, level, destination, registry);
      case "tom":
        return this.tom(time, level, destination, registry);
      case "crash":
        return this.crash(time, level, destination, registry);
      case "perc":
      default:
        return this.perc(time, level, destination, registry);
    }
  }

  kick(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(155, time);
    osc.frequency.exponentialRampToValueAtTime(44, time + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.95, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.36);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + 0.4);
    finish(registry, [osc], [gain]);
  }

  snare(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1900, time);
    filter.Q.setValueAtTime(0.8, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.5, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    noise.start(time);
    noise.stop(time + 0.22);

    const body = ctx.createOscillator();
    body.type = "triangle";
    body.frequency.setValueAtTime(185, time);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, time);
    bodyGain.gain.linearRampToValueAtTime(velocity * 0.22, time + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    body.connect(bodyGain);
    bodyGain.connect(destination);
    body.start(time);
    body.stop(time + 0.14);

    finish(registry, [noise, body], [filter, gain, bodyGain]);
  }

  hat(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(7200, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.24, time + 0.001);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    noise.start(time);
    noise.stop(time + 0.07);
    finish(registry, [noise], [filter, gain]);
  }

  clap(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const sources = [];
    const nodes = [];
    for (let burst = 0; burst < 3; burst += 1) {
      const offset = burst * 0.012;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1250, time + offset);
      filter.Q.setValueAtTime(1.4, time + offset);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time + offset);
      gain.gain.linearRampToValueAtTime(velocity * (0.3 - burst * 0.05), time + offset + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + offset + 0.05);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(destination);
      noise.start(time + offset);
      noise.stop(time + offset + 0.06);
      sources.push(noise);
      nodes.push(filter, gain);
    }
    finish(registry, sources, nodes);
  }

  tom(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(230, time);
    osc.frequency.exponentialRampToValueAtTime(105, time + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.6, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(time);
    osc.stop(time + 0.3);
    finish(registry, [osc], [gain]);
  }

  perc(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1600 + velocity * 900, time);
    filter.Q.setValueAtTime(2.4, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.3, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    noise.start(time);
    noise.stop(time + 0.14);
    finish(registry, [noise], [filter, gain]);
  }

  crash(time, velocity, destination, registry) {
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(4200, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(velocity * 0.32, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 1.4);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    noise.start(time);
    noise.stop(time + 1.5);
    finish(registry, [noise], [filter, gain]);
  }
}
