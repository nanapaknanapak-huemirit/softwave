import { clamp } from "./util.js";

const PART_PANS = Object.freeze({
  pad: -0.12,
  chords: 0.16,
  bass: 0,
  arp: 0.32,
  melody: 0.1,
  vocals: 0,
  harmony: 0,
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
  vocals: 0.22,
  harmony: 0.2
});

const DELAY_SENDS = Object.freeze({
  drums: 0,
  bass: 0,
  pad: 0.25,
  chords: 0.28,
  arp: 0.45,
  melody: 0.45,
  vocals: 0.06,
  harmony: 0.05
});

export function partReverbSend(name) {
  return REVERB_SENDS[name] ?? 0.5;
}

export function partDelaySend(name) {
  return DELAY_SENDS[name] ?? 0.45;
}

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
  pad: 0.76,
  chords: 0.76,
  arp: 0.8,
  melody: 0.76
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
    for (let i = 0; i < length; i += 1) {
      data[i] = (random() * 2 - 1) * Math.pow(1 - i / length, decay);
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
  compressor.threshold.value = -18;
  compressor.knee.value = 18;
  compressor.ratio.value = 2;
  compressor.attack.value = 0.012;
  compressor.release.value = 0.22;

  const highpass = track(ctx.createBiquadFilter());
  highpass.type = "highpass";
  highpass.frequency.value = 30;

  const limiter = track(ctx.createDynamicsCompressor());
  limiter.threshold.value = -2;
  limiter.knee.value = 0;
  limiter.ratio.value = 8;
  limiter.attack.value = 0.005;
  limiter.release.value = 0.18;

  const dry = track(ctx.createGain());
  dry.gain.value = 1;

  dry.connect(highpass);
  highpass.connect(compressor);
  compressor.connect(limiter);
  limiter.connect(master);
  master.connect(destination);

  const reverb = track(ctx.createConvolver());
  reverb.buffer = makeImpulseResponse(ctx, preset.reverb.seconds, preset.reverb.decay);
  const reverbSend = track(ctx.createGain());
  reverbSend.gain.value = preset.reverb.mix;
  const reverbReturn = track(ctx.createGain());
  reverbReturn.gain.value = 0.9;
  reverbSend.connect(reverb);
  reverb.connect(reverbReturn);
  reverbReturn.connect(compressor);

  const delay = track(ctx.createDelay(2));
  delay.delayTime.value = Math.max(0.02, preset.delay.time);
  const feedback = track(ctx.createGain());
  feedback.gain.value = clamp(preset.delay.feedback, 0, 0.85);
  const delaySend = track(ctx.createGain());
  delaySend.gain.value = preset.delay.mix;
  const delayReturn = track(ctx.createGain());
  delayReturn.gain.value = 0.9;
  delaySend.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(delayReturn);
  delayReturn.connect(compressor);

  const vocalBus = track(ctx.createGain());
  const vocalHighpass = track(ctx.createBiquadFilter());
  vocalHighpass.type = "highpass";
  vocalHighpass.frequency.value = 70;
  const vocalTone = track(ctx.createBiquadFilter());
  vocalTone.type = "lowshelf";
  vocalTone.frequency.value = 220;
  vocalTone.gain.value = 0;
  const vocalPresence = track(ctx.createBiquadFilter());
  vocalPresence.type = "peaking";
  vocalPresence.frequency.value = 2600;
  vocalPresence.Q.value = 0.9;
  vocalPresence.gain.value = 2.5;
  const vocalDeEss = track(ctx.createBiquadFilter());
  vocalDeEss.type = "highshelf";
  vocalDeEss.frequency.value = 6800;
  vocalDeEss.gain.value = -1.5;
  const vocalCompressor = track(ctx.createDynamicsCompressor());
  vocalCompressor.threshold.value = -22;
  vocalCompressor.knee.value = 18;
  vocalCompressor.ratio.value = 3;
  vocalCompressor.attack.value = 0.004;
  vocalCompressor.release.value = 0.16;
  vocalBus.connect(vocalHighpass);
  vocalHighpass.connect(vocalTone);
  vocalTone.connect(vocalPresence);
  vocalPresence.connect(vocalDeEss);
  vocalDeEss.connect(vocalCompressor);
  vocalCompressor.connect(dry);

  const parts = {};
  for (const name of ["pad", "chords", "bass", "arp", "melody", "vocals", "harmony", "drums"]) {
    const gain = track(ctx.createGain());
    gain.gain.value = 1;
    const isVoice = name === "vocals" || name === "harmony";
    const output = isVoice ? vocalBus : dry;
    let bus = gain;
    if (!isVoice && typeof ctx.createStereoPanner === "function") {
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
      (isVoice ? vocalCompressor : bus).connect(send);
      send.connect(reverbSend);
    }

    const delayAmount = partDelaySend(name);
    if (delayAmount > 0) {
      const send = track(ctx.createGain());
      send.gain.value = delayAmount;
      (isVoice ? vocalCompressor : bus).connect(send);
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
  for (const [name, state] of Object.entries(mixState)) {
    const gain = parts[name];
    if (!gain || !state) continue;
    const audible = !state.muted && (!anySolo || state.solo);
    const focus = anySolo ? 1 : vocalDuckFactor(name, vocalFocus);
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
