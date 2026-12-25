import test from "node:test";
import assert from "node:assert/strict";

import { Kit } from "../assets/js/instruments.js";
import { getNeuralBank, resetNeuralBank } from "../assets/js/neural-voice.js";
import { LinePreview } from "../assets/js/preview.js";

const SR = 44100;

const PRESET = {
  id: "test",
  tempo: 118,
  lead: { cutoff: 2400, wave: "triangle" },
  pad: { attack: 0.4 },
  reverb: { mix: 0.3 }
};

function makeAudioContext() {
  const gainNode = () => ({
    gain: {
      value: 1,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {}
    },
    context: { currentTime: 0 },
    connect() {},
    disconnect() {}
  });
  const ctx = {
    sampleRate: SR,
    currentTime: 0,
    state: "running",
    destination: { connect() {}, disconnect() {} },
    sources: [],
    oscillators: [],
    periodicWaves: [],
    filters: [],
    filterQs: [],
    filterFrequencies: [],
    createGain: gainNode,
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return {
        length,
        sampleRate,
        channelData: data,
        copyToChannel(source) {
          data.set(source);
        },
        getChannelData() {
          return data;
        }
      };
    },
    createBufferSource() {
      const source = {
        buffer: null,
        started: null,
        connect() {},
        disconnect() {},
        addEventListener() {},
        start(when, offset) {
          this.started = { when, offset };
        },
        stop() {}
      };
      ctx.sources.push(source);
      return source;
    },
    createOscillator() {
      const osc = {
        type: "sine",
        frequency: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        detune: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {},
        disconnect() {},
        addEventListener() {},
        start() {},
        stop() {},
        setPeriodicWave() {}
      };
      ctx.oscillators.push(osc);
      return osc;
    },
    createBiquadFilter() {
      const filter = {
        type: "",
        frequency: {
          setValueAtTime(value) {
            ctx.filterFrequencies.push([filter.type, Number(value)]);
          },
          linearRampToValueAtTime() {}
        },
        Q: {
          setValueAtTime(value) {
            ctx.filterQs.push(Number(value));
          }
        },
        gain: { setValueAtTime() {} },
        connect() {},
        disconnect() {}
      };
      ctx.filters.push(filter);
      return filter;
    },
    createStereoPanner() {
      return {
        pan: { setValueAtTime() {}, value: 0 },
        connect() {},
        disconnect() {}
      };
    },
    createPeriodicWave(real, imag) {
      ctx.periodicWaves.push(imag);
      return {};
    }
  };
  return ctx;
}

const VOCAL_EVENT = {
  part: "vocals",
  beat: 0,
  dur: 1,
  midi: 60,
  velocity: 0.8,
  vowel: "aa",
  onset: ["l"],
  coda: ["n"]
};

test("fallback voice uses a darkened pulse instead of sawtooth oscillators", () => {
  resetNeuralBank();
  const ctx = makeAudioContext();
  const kit = new Kit(
    ctx,
    PRESET,
    0.5,
    { voice: "female", diction: 0.99, breath: 0.41, vibrato: 0.32 },
    { test: PRESET }
  );
  const destination = ctx.createGain();
  kit.play(VOCAL_EVENT, 0, destination, []);
  assert.ok(ctx.oscillators.length > 0, "fallback voice schedules oscillators");
  assert.ok(
    ctx.oscillators.every((osc) => osc.type !== "sawtooth"),
    "lead fallback never uses a sawtooth oscillator"
  );
  assert.equal(ctx.periodicWaves.length, 1, "fallback uses a periodic pulse wave");
  const imag = ctx.periodicWaves[0];
  const ratio = Math.abs(imag[8] / imag[2]);
  assert.ok(ratio < 0.07, `upper harmonic rolloff is steep enough (got ${ratio.toFixed(3)})`);
  assert.ok(
    ctx.filterFrequencies.some(
      ([type, value]) => type === "lowpass" && value >= 5000 && value <= 6500
    ),
    "fallback keeps consonant brightness while still softening the buzz"
  );
  assert.ok(
    ctx.filterQs.every((q) => q <= 2.4),
    "fallback formant resonators stay smooth rather than buzzy"
  );

  const blendCtx = makeAudioContext();
  const blendKit = new Kit(
    blendCtx,
    PRESET,
    0.5,
    { voice: "blend", diction: 0.99, breath: 0.41, vibrato: 0.32 },
    { test: PRESET }
  );
  blendKit.play(VOCAL_EVENT, 0, blendCtx.createGain(), []);
  assert.ok(
    blendCtx.oscillators.every((osc) => osc.type !== "sawtooth"),
    "text blend fallback has no sawtooth shimmer"
  );
});

function installPreviewBank(t) {
  const keys = ["document", "fetch", "OfflineAudioContext", "webkitOfflineAudioContext"];
  const saved = new Map(keys.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const data = new Float32Array(4410);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.sin((2 * Math.PI * 220 * i) / SR) * 0.25;
  }
  const manifest = {
    version: 1,
    sampleRate: SR,
    referenceMidi: 57,
    referenceHz: 220,
    voices: {
      female: {
        file: "female.wav",
        sampleRate: SR,
        vowels: {
          aa: [{ offset: 0, length: data.length, midi: 57, hz: 220, gain: 1 }]
        },
        units: {}
      }
    }
  };
  class FakeOfflineAudioContext {
    constructor() {
      this.sampleRate = SR;
    }
    decodeAudioData() {
      return Promise.resolve({
        numberOfChannels: 1,
        sampleRate: SR,
        getChannelData: () => data
      });
    }
  }
  globalThis.document = { baseURI: "https://studio.test/softwave/index.html" };
  globalThis.OfflineAudioContext = FakeOfflineAudioContext;
  globalThis.webkitOfflineAudioContext = undefined;
  globalThis.fetch = async (url) => {
    const href = String(url);
    if (href.endsWith("assets/audio/neural/manifest.json")) {
      return { ok: true, status: 200, json: async () => manifest };
    }
    if (href.endsWith("assets/audio/neural/female.wav")) {
      return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(16) };
    }
    return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
  };
  resetNeuralBank();
  t.after(() => {
    resetNeuralBank();
    for (const key of keys) {
      if (saved.get(key)) Object.defineProperty(globalThis, key, saved.get(key));
      else delete globalThis[key];
    }
  });
}

function makeTransport(ctx) {
  return {
    ctx,
    playing: false,
    ensureContext: () => ctx,
    pause() {}
  };
}

test("voice audition loads the neural bank before rendering", async (t) => {
  installPreviewBank(t);
  const ctx = makeAudioContext();
  const preview = new LinePreview(makeTransport(ctx));
  const arrangement = {
    preset: PRESET,
    presets: { test: PRESET },
    secondsPerBeat: 0.5,
    voice: { voice: "female", diction: 0.99, breath: 0.41, vibrato: 0.32, choirSize: 4 }
  };
  assert.equal(getNeuralBank(), null);
  const started = await preview.audition(arrangement, "female");
  assert.equal(started, true);
  assert.ok(getNeuralBank(), "audition loads the local voice bank");
  assert.ok(ctx.sources.length >= 1, "audition schedules neural phrase buffers");
  assert.ok(
    ctx.sources[0].buffer.channelData.some((sample) => Math.abs(sample) > 0.001),
    "the neural audition buffer contains audible audio"
  );
  assert.equal(ctx.oscillators.length, 0, "audition does not fall back to oscillators");
  assert.ok(
    ctx.filterFrequencies.some(
      ([type, value]) => type === "lowpass" && value >= 8000 && value <= 10000
    ),
    "neural audition stays open enough for consonant articulation"
  );
  preview.stop();
});

test("line preview loads the neural bank before rendering", async (t) => {
  installPreviewBank(t);
  const ctx = makeAudioContext();
  const preview = new LinePreview(makeTransport(ctx));
  const note = {
    part: "vocals",
    beat: 0,
    dur: 1,
    midi: 60,
    velocity: 0.85,
    vowel: "aa",
    syllable: "la",
    lineIndex: 0
  };
  const arrangement = {
    preset: PRESET,
    presets: { test: PRESET },
    secondsPerBeat: 0.5,
    voice: { voice: "female", diction: 0.99, breath: 0.41, vibrato: 0.32, choirSize: 4 },
    parts: { melody: [], vocals: [note], harmony: [] }
  };
  const started = await preview.playLine(arrangement, 0);
  assert.equal(started, true);
  assert.ok(getNeuralBank(), "line preview loads the local voice bank");
  assert.ok(
    ctx.sources.some((source) => source.buffer?.channelData?.some((sample) => Math.abs(sample) > 0.001)),
    "line preview schedules an audible neural phrase buffer"
  );
  preview.stop();
});
