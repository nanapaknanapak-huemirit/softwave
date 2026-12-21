import test from "node:test";
import assert from "node:assert/strict";

import { Kit } from "../assets/js/instruments.js";
import { LinePreview } from "../assets/js/preview.js";
import {
  getNeuralBank,
  resetNeuralBank,
  synthesizePhrase
} from "../assets/js/neural-voice.js";

const SR = 44100;

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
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

function makeBank({ nextOffset = 0, units = {} } = {}) {
  const data = new Float32Array(80000);
  const vowelLength = 4410;
  for (let i = 0; i < vowelLength; i += 1) data[i] = 0;
  let offset = vowelLength;
  for (const [key, unit] of Object.entries(units)) {
    const length = Math.round(unit.seconds * SR);
    for (let i = 0; i < length; i += 1) {
      const t = i / SR;
      data[offset + i] = unit.fill != null
        ? unit.fill
        : Math.sin(2 * Math.PI * unit.hz * t) * 0.25;
    }
    unit.unit.offset = offset;
    unit.unit.length = length;
    offset += length;
  }
  return {
    sampleRate: SR,
    referenceMidi: 57,
    referenceHz: 220,
    voices: {
      female: {
        sampleRate: SR,
        data,
        vowels: {
          aa: [{ offset: 0, length: vowelLength, midi: 65, hz: midiToHz(65), gain: 1 }]
        },
        units: Object.fromEntries(
          Object.entries(units).map(([key, unit]) => [key, unit.unit])
        )
      }
    }
  };
}

const phraseOptions = {
  sampleRate: SR,
  secondsPerBeat: 0.5,
  settings: { diction: 1, breath: 0, vibrato: 0 },
  style: {
    consonantGain: 1,
    consonantLength: 1,
    vibratoDepth: 1,
    breath: 1,
    glide: 1,
    attack: 1,
    release: 1
  },
  plan: { level: 1 },
  leadIn: 0
};

test("voiced coda consonants resample to the note pitch", () => {
  const bank = makeBank({
    units: {
      n: { seconds: 0.16, hz: 220, unit: { kind: "consonant", gain: 1 } }
    }
  });
  const note = {
    beat: 0,
    dur: 1,
    midi: 65,
    vowel: "aa",
    onset: [],
    coda: ["n"],
    velocity: 0.8
  };
  const phrase = synthesizePhrase(bank, "female", [note], phraseOptions);
  const hz = midiToHz(65);
  const rate = Math.min(3.5, Math.max(0.55, hz / 220));
  const codaSeconds = 0.16 / rate;
  const noteEnd = Math.round(0.5 * SR);
  const codaStart = noteEnd - Math.round(codaSeconds * SR);
  const measured = zeroCrossingHz(
    phrase.data,
    SR,
    (codaStart + 0.02 * SR) / SR,
    (noteEnd - 0.02 * SR) / SR
  );
  assert.ok(
    Math.abs(measured - hz) / hz < 0.08,
    `coda pitch ${measured.toFixed(1)} Hz should track note ${hz.toFixed(1)} Hz`
  );
  assert.ok(
    Math.abs(codaStart - (noteEnd - 0.1008 * SR)) < 0.004 * SR,
    "coda is shortened by the resample rate"
  );
});

test("a long coda cluster leaves a protected vowel before the consonants", () => {
  const bank = makeBank({
    units: {
      l: { seconds: 0.16, fill: 0.25, unit: { kind: "consonant", gain: 1 } },
      d: { seconds: 0.16, fill: 0.25, unit: { kind: "consonant", gain: 1 } },
      z: { seconds: 0.16, fill: 0.25, unit: { kind: "consonant", gain: 1 } }
    }
  });
  const data = bank.voices.female.data;
  for (let i = 0; i < 4410; i += 1) data[i] = -0.25;
  const note = {
    beat: 0,
    dur: 1,
    midi: 65,
    vowel: "aa",
    onset: [],
    coda: ["l", "d", "z"],
    velocity: 0.8
  };
  const phrase = synthesizePhrase(bank, "female", [note], phraseOptions);
  const vowelProbe = Math.round(0.1 * SR);
  const codaProbe = Math.round(0.2 * SR);
  assert.ok(
    phrase.data[vowelProbe] < -0.005,
    "the vowel is still audible after 100 ms"
  );
  assert.ok(
    phrase.data[codaProbe] > 0.005,
    "the coda cluster starts after the protected vowel window"
  );
});

function makeAudioContext() {
  const ctx = {
    sampleRate: SR,
    currentTime: 0,
    destination: { connect() {}, disconnect() {} },
    sources: [],
    oscillators: [],
    periodicWaves: 0,
    createGain: () => ({
      gain: {
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        setTargetAtTime() {},
        cancelScheduledValues() {}
      },
      connect() {},
      disconnect() {}
    }),
    createBuffer: (channels, length, sampleRate) => {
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
        setPeriodicWave() {
          ctx.periodicWaves += 1;
        }
      };
      ctx.oscillators.push(osc);
      return osc;
    },
    createBiquadFilter: () => ({
      type: "",
      frequency: {
        setValueAtTime() {},
        linearRampToValueAtTime() {}
      },
      Q: { setValueAtTime() {} },
      gain: { setValueAtTime() {} },
      connect() {},
      disconnect() {}
    }),
    createStereoPanner: () => ({
      pan: { setValueAtTime() {} },
      connect() {},
      disconnect() {}
    }),
    createPeriodicWave() {
      return {};
    }
  };
  return ctx;
}

const PRESET = {
  id: "test",
  tempo: 118,
  lead: { cutoff: 2400, wave: "triangle" },
  pad: { attack: 0.4 },
  reverb: { mix: 0.3 }
};

test("fallback synthesis avoids sawtooth oscillators and uses the soft glottal wave", () => {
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
  kit.play(
    {
      part: "vocals",
      beat: 0,
      dur: 1,
      midi: 60,
      velocity: 0.8,
      vowel: "aa",
      onset: ["l"],
      coda: ["n"]
    },
    0,
    destination,
    []
  );
  assert.ok(ctx.oscillators.length > 0, "fallback voice schedules oscillators");
  assert.ok(
    ctx.oscillators.every((osc) => osc.type !== "sawtooth"),
    "fallback voice does not use sawtooth oscillators"
  );
  assert.ok(ctx.periodicWaves > 0, "fallback voice uses a periodic glottal wave");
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
  const requests = [];
  class FakeOfflineAudioContext {
    constructor(channels, length, sampleRate) {
      this.sampleRate = sampleRate;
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
    requests.push(href);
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
  return requests;
}

test("LinePreview audition loads the neural bank and schedules a neural phrase", async (t) => {
  const requests = installPreviewBank(t);
  const ctx = makeAudioContext();
  let paused = false;
  const transport = {
    ctx,
    playing: false,
    ensureContext: () => ctx,
    pause: () => {
      paused = true;
    }
  };
  const preview = new LinePreview(transport);
  const arrangement = {
    preset: PRESET,
    presets: { test: PRESET },
    secondsPerBeat: 0.5,
    voice: { voice: "female", diction: 0.99, breath: 0.41, vibrato: 0.32, choirSize: 4 }
  };
  assert.equal(getNeuralBank(), null);
  const started = await preview.audition(arrangement, "female");
  assert.equal(started, true);
  assert.ok(getNeuralBank(), "audition loads the bank when it was not ready yet");
  assert.ok(
    requests.some((url) => url.endsWith("assets/audio/neural/manifest.json")),
    "audition requests the neural manifest"
  );
  assert.ok(
    requests.some((url) => url.endsWith("assets/audio/neural/female.wav")),
    "audition requests the female neural samples"
  );
  assert.equal(paused, false, "audition does not pause an idle transport");
  assert.equal(ctx.sources.length, 1, "the three audition notes render as one neural phrase");
  assert.ok(ctx.sources[0].started, "the neural phrase buffer is scheduled");
  assert.ok(
    ctx.sources[0].buffer.channelData.some((sample) => Math.abs(sample) > 0.001),
    "the audition phrase contains audible audio"
  );
  assert.equal(ctx.oscillators.length, 0, "audition uses the neural bank instead of the formant fallback");
  preview.stop();
});
