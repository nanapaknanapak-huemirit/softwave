import { clamp } from "./util.js";

const PART_PANS = Object.freeze({
  pad: -0.18,
  chords: 0.22,
  bass: 0,
  arp: 0.4,
  melody: 0.14,
  vocals: 0,
  harmony: -0.12,
  drums: 0
});

export function partPan(name, preset = {}) {
  const base = preset.pan?.[name] ?? PART_PANS[name] ?? 0;
  const width = Number.isFinite(preset.width) ? preset.width : 1;
  return clamp(base * width, -1, 1);
}

const REVERB_SENDS = Object.freeze({
  drums: 0,
  bass: 0.2,
  pad: 0.7,
  chords: 0.6,
  arp: 0.5,
  melody: 0.5,
  vocals: 0.16,
  harmony: 0.16
});

const DELAY_SENDS = Object.freeze({
  drums: 0,
  bass: 0,
  pad: 0.25,
  chords: 0.28,
  arp: 0.45,
  melody: 0.45,
  vocals: 0.04,
  harmony: 0.04
});

export function partReverbSend(name) {
  return REVERB_SENDS[name] ?? 0.5;
}

export function partDelaySend(name) {
  return DELAY_SENDS[name] ?? 0.45;
}

export const MASTER_CEILING = 0.891;

export const MASTER_CHAIN = Object.freeze({
  order: Object.freeze(["highpass", "glue", "softClip", "limiter", "trim"]),
  highpassHz: 30,
  glue: Object.freeze({
    threshold: -20,
    knee: 18,
    ratio: 2.5,
    attack: 0.012,
    release: 0.22
  }),
  softClip: Object.freeze({
    drive: 1.15,
    samples: 4096,
    oversample: "2x"
  }),
  limiter: Object.freeze({
    threshold: -1.5,
    knee: 0,
    ratio: 16,
    attack: 0.003,
    release: 0.12
  }),
  trim: 0.94
});

export function softClipCurve(amount = 1.12, samples = 2048) {
  const drive = Math.max(1, Number(amount) || 1);
  const size = Math.max(2, Math.round(Number(samples) || 2048));
  const curve = new Float32Array(size);
  const norm = Math.tanh(drive);
  for (let index = 0; index < size; index += 1) {
    const x = (index / (size - 1)) * 2 - 1;
    curve[index] = Math.tanh(x * drive) / norm;
  }
  return curve;
}

const VOCAL_DUCK = Object.freeze({
  pad: 0.68,
  chords: 0.68,
  arp: 0.72,
  melody: 0.62
});

export function vocalDuckFactor(part, active = false) {
  if (!active) return 1;
  return VOCAL_DUCK[part] ?? 1;
}

export function makeImpulseResponse(ctx, seconds = 2.5, decay = 2.5) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const impulse = ctx.createBuffer(2, length, rate);
  let state = 0x2545f491;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    let smooth = 0;
    for (let i = 0; i < length; i += 1) {
      const grain = random() * 2 - 1;
      smooth += (grain - smooth) * 0.42;
      data[i] = smooth * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export function buildMix(ctx, preset, destination = ctx.destination) {
  const nodes = [];
  const track = (node) => {
    nodes.push(node);
    return node;
  };

  const master = track(ctx.createGain());
  master.gain.value = 0.85;

  const compressor = track(ctx.createDynamicsCompressor());
  compressor.threshold.value = MASTER_CHAIN.glue.threshold;
  compressor.knee.value = MASTER_CHAIN.glue.knee;
  compressor.ratio.value = MASTER_CHAIN.glue.ratio;
  compressor.attack.value = MASTER_CHAIN.glue.attack;
  compressor.release.value = MASTER_CHAIN.glue.release;

  const highpass = track(ctx.createBiquadFilter());
  highpass.type = "highpass";
  highpass.frequency.value = MASTER_CHAIN.highpassHz;

  const softClip = track(ctx.createWaveShaper());
  softClip.curve = softClipCurve(MASTER_CHAIN.softClip.drive, MASTER_CHAIN.softClip.samples);
  softClip.oversample = MASTER_CHAIN.softClip.oversample;

  const limiter = track(ctx.createDynamicsCompressor());
  limiter.threshold.value = MASTER_CHAIN.limiter.threshold;
  limiter.knee.value = MASTER_CHAIN.limiter.knee;
  limiter.ratio.value = MASTER_CHAIN.limiter.ratio;
  limiter.attack.value = MASTER_CHAIN.limiter.attack;
  limiter.release.value = MASTER_CHAIN.limiter.release;

  const trim = track(ctx.createGain());
  trim.gain.value = MASTER_CHAIN.trim;

  const dry = track(ctx.createGain());
  dry.gain.value = 1;

  dry.connect(highpass);
  highpass.connect(compressor);
  compressor.connect(softClip);
  softClip.connect(limiter);
  limiter.connect(trim);
  trim.connect(master);
  master.connect(destination);

  const reverb = track(ctx.createConvolver());
  reverb.buffer = makeImpulseResponse(ctx, preset.reverb.seconds, preset.reverb.decay);
  const reverbSend = track(ctx.createGain());
  reverbSend.gain.value = preset.reverb.mix;
  const reverbPre = track(ctx.createDelay(0.2));
  reverbPre.delayTime.value = 0.024;
  const reverbReturn = track(ctx.createGain());
  reverbReturn.gain.value = 0.9;
  const reverbHighpass = track(ctx.createBiquadFilter());
  reverbHighpass.type = "highpass";
  reverbHighpass.frequency.value = 220;
  reverbSend.connect(reverbPre);
  reverbPre.connect(reverb);
  reverb.connect(reverbReturn);
  reverbReturn.connect(reverbHighpass);
  reverbHighpass.connect(compressor);

  const delay = track(ctx.createDelay(2));
  delay.delayTime.value = Math.max(0.02, preset.delay.time);
  const feedback = track(ctx.createGain());
  feedback.gain.value = clamp(preset.delay.feedback, 0, 0.85);
  const delayDamp = track(ctx.createBiquadFilter());
  delayDamp.type = "lowpass";
  delayDamp.frequency.value = 6000;
  const delayLowCut = track(ctx.createBiquadFilter());
  delayLowCut.type = "highpass";
  delayLowCut.frequency.value = 300;
  const delaySend = track(ctx.createGain());
  delaySend.gain.value = preset.delay.mix;
  const delayReturn = track(ctx.createGain());
  delayReturn.gain.value = 0.9;
  delaySend.connect(delay);
  delay.connect(delayDamp);
  delayDamp.connect(delayLowCut);
  delayLowCut.connect(feedback);
  feedback.connect(delay);
  delay.connect(delayReturn);
  delayReturn.connect(compressor);

  const vocalBus = track(ctx.createGain());
  const vocalHighpass = track(ctx.createBiquadFilter());
  vocalHighpass.type = "highpass";
  vocalHighpass.frequency.value = 100;
  const vocalTone = track(ctx.createBiquadFilter());
  vocalTone.type = "lowshelf";
  vocalTone.frequency.value = 220;
  vocalTone.gain.value = -1.5;
  const vocalPresence = track(ctx.createBiquadFilter());
  vocalPresence.type = "peaking";
  vocalPresence.frequency.value = 2800;
  vocalPresence.Q.value = 0.8;
  vocalPresence.gain.value = 3.5;
  const vocalDeEssBand = track(ctx.createBiquadFilter());
  vocalDeEssBand.type = "highpass";
  vocalDeEssBand.frequency.value = 5500;
  vocalDeEssBand.Q.value = 0.7;
  const vocalDeEssInvert = track(ctx.createGain());
  vocalDeEssInvert.gain.value = -1;
  const vocalDeEssComp = track(ctx.createDynamicsCompressor());
  vocalDeEssComp.threshold.value = -18;
  vocalDeEssComp.knee.value = 6;
  vocalDeEssComp.ratio.value = 4;
  vocalDeEssComp.attack.value = 0.003;
  vocalDeEssComp.release.value = 0.12;
  const vocalSum = track(ctx.createGain());
  vocalSum.gain.value = 1;
  const vocalCompressor = track(ctx.createDynamicsCompressor());
  vocalCompressor.threshold.value = -22;
  vocalCompressor.knee.value = 18;
  vocalCompressor.ratio.value = 3;
  vocalCompressor.attack.value = 0.004;
  vocalCompressor.release.value = 0.16;
  const vocalAir = track(ctx.createBiquadFilter());
  vocalAir.type = "highshelf";
  vocalAir.frequency.value = 11000;
  vocalAir.gain.value = 1.8;
  const vocalMakeup = track(ctx.createGain());
  vocalMakeup.gain.value = 1.05;
  vocalBus.connect(vocalHighpass);
  vocalHighpass.connect(vocalTone);
  vocalTone.connect(vocalPresence);
  vocalPresence.connect(vocalSum);
  vocalPresence.connect(vocalDeEssBand);
  vocalDeEssBand.connect(vocalDeEssInvert);
  vocalDeEssInvert.connect(vocalSum);
  vocalDeEssBand.connect(vocalDeEssComp);
  vocalDeEssComp.connect(vocalSum);
  vocalSum.connect(vocalCompressor);
  vocalCompressor.connect(vocalAir);
  vocalAir.connect(vocalMakeup);
  vocalMakeup.connect(dry);

  const parts = {};
  for (const name of ["pad", "chords", "bass", "arp", "melody", "vocals", "harmony", "drums"]) {
    const gain = track(ctx.createGain());
    gain.gain.value = 1;
    const isVoice = name === "vocals" || name === "harmony";
    const output = isVoice ? vocalBus : dry;
    let bus = gain;
    if ((!isVoice || name === "harmony") && typeof ctx.createStereoPanner === "function") {
      const panner = track(ctx.createStereoPanner());
      panner.pan.value = partPan(name, preset);
      gain.connect(panner);
      panner.connect(output);
      bus = panner;
    } else {
      gain.connect(output);
    }

    const reverbAmount = partReverbSend(name);
    if (reverbAmount > 0) {
      const send = track(ctx.createGain());
      send.gain.value = reverbAmount;
      (isVoice ? vocalMakeup : bus).connect(send);
      send.connect(reverbSend);
    }

    const delayAmount = partDelaySend(name);
    if (delayAmount > 0) {
      const send = track(ctx.createGain());
      send.gain.value = delayAmount;
      (isVoice ? vocalMakeup : bus).connect(send);
      send.connect(delaySend);
    }

    parts[name] = gain;
  }

  return {
    master,
    compressor,
    parts,
    reverb,
    delay,
    reverbSend,
    delaySend,
    setMasterVolume(value) {
      master.gain.setTargetAtTime(clamp(value, 0, 1), ctx.currentTime, 0.02);
    },
    dispose() {
      for (const node of nodes) {
        try {
          node.disconnect();
        } catch {
          /* already detached */
        }
      }
    }
  };
}

export function applyMix(mixState, parts, { immediate = false, vocalFocus = false } = {}) {
  if (!mixState || !parts) return;
  const anySolo = Object.values(mixState).some((state) => state && state.solo);
  const vocals = mixState.vocals;
  const vocalsAudible =
    Boolean(vocals) && !vocals.muted && (!anySolo || vocals.solo) && vocals.volume > 0.02;
  const duckActive = vocalFocus && vocalsAudible && !anySolo;
  for (const [name, state] of Object.entries(mixState)) {
    const gain = parts[name];
    if (!gain || !state) continue;
    const audible = !state.muted && (!anySolo || state.solo);
    const focus = duckActive ? vocalDuckFactor(name, true) : 1;
    const value = audible ? clamp(state.volume, 0, 1) * focus : 0;
    const param = gain.gain;
    const now = gain.context.currentTime;
    param.cancelScheduledValues(now);
    if (immediate) {
      param.setValueAtTime(value, now);
    } else {
      param.setTargetAtTime(value, now, 0.02);
    }
  }
}
