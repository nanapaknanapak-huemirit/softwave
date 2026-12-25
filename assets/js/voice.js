import {
  VOWEL_KEYS,
  consonantProfile,
  splitVowelGroups,
  syllablePhonemes,
  vowelKeyForGroup
} from "./phonemes.js";

export {
  VOWEL_KEYS,
  consonantProfile,
  splitVowelGroups,
  syllablePhonemes,
  vowelKeyForGroup
};

const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

const clampRange = (value, min, max) => {
  const number = Number(value);
  return Math.min(max, Math.max(min, Number.isFinite(number) ? number : min));
};

export const VOCAL_STYLE_DEFAULT = Object.freeze({
  consonantGain: 1,
  consonantLength: 1,
  articulation: 1,
  onsetBudget: 1,
  codaBudget: 1,
  vibratoRate: 5.1,
  vibratoDepth: 1,
  vibratoDelay: 1,
  breath: 1,
  formantScale: 1,
  glide: 1,
  attack: 1,
  release: 1,
  sustain: 1,
  dip: 1
});

export function vocalStyleFor(preset) {
  const source = preset && typeof preset === "object" ? preset : {};
  const lead = source.lead && typeof source.lead === "object" ? source.lead : {};
  const pad = source.pad && typeof source.pad === "object" ? source.pad : {};
  const reverb = source.reverb && typeof source.reverb === "object" ? source.reverb : {};
  const tempo = clampRange(source.tempo ?? 96, 40, 200);
  const cutoff = clampRange(lead.cutoff ?? 2400, 300, 8000);
  const padAttack = clampRange(pad.attack ?? 0.4, 0.02, 4);
  const space = clampRange((reverb.mix ?? 0.3) / 0.6, 0, 1);
  const energy = clampRange((tempo - 48) / 92, 0, 1);
  const bright = clampRange((cutoff - 1400) / 2200, 0, 1);
  const slow = clampRange((padAttack - 0.08) / 3.1, 0, 1);
  const wave = String(lead.wave || "triangle").toLowerCase();
  const waveEdge = { sawtooth: 0.8, square: 0.9, triangle: 0.35, sine: 0.12 }[wave] ?? 0.4;
  const hardness = clampRange(waveEdge * 0.65 + bright * 0.25 + energy * 0.2, 0, 1);
  return {
    consonantGain: 0.72 + 0.55 * hardness,
    consonantLength: 0.82 + 0.4 * hardness,
    articulation: 0.78 + 0.45 * hardness,
    onsetBudget: 0.85 + 0.3 * hardness,
    codaBudget: 0.85 + 0.3 * hardness,
    vibratoRate: 4.4 + 1.4 * energy + 0.2 * space,
    vibratoDepth: 0.85 + 0.55 * slow + 0.25 * space,
    vibratoDelay: 0.75 + 0.6 * slow,
    breath: 0.8 + 0.45 * space + 0.2 * slow,
    formantScale: 0.95 + 0.08 * bright - 0.02 * space,
    glide: 0.75 + 0.7 * slow + 0.2 * space,
    attack: 0.8 + 0.5 * slow,
    release: 0.9 + 0.4 * slow + 0.15 * space,
    sustain: 1,
    dip: 1.05 - 0.35 * hardness
  };
}

export const VOICE_IDS = ["none", "blend", "female", "male", "choir"];

export const VOICE_LABELS = {
  none: "No vocals",
  blend: "Text blend",
  female: "Soft female",
  male: "Male voice",
  choir: "Choir"
};

export const DEFAULT_VOICE = Object.freeze({
  voice: "none",
  vibrato: 0.35,
  breath: 0.3,
  diction: 0.75,
  choirSize: 4
});

const FEMALE_FORMANTS = {
  iy: [[280, 1, 9], [2790, 0.5, 11], [3310, 0.2, 12]],
  ih: [[400, 1, 8], [2000, 0.5, 10], [2700, 0.2, 12]],
  ey: [[380, 1, 8], [2200, 0.5, 10], [2850, 0.2, 12]],
  eh: [[600, 1, 8], [1950, 0.5, 10], [2750, 0.22, 12]],
  ae: [[760, 1, 8], [1850, 0.5, 10], [2750, 0.22, 12]],
  aa: [[850, 1, 8], [1220, 0.55, 10], [2800, 0.2, 12]],
  ao: [[590, 1, 8], [880, 0.6, 10], [2800, 0.2, 12]],
  ow: [[520, 1, 8], [950, 0.6, 10], [2750, 0.2, 12]],
  uh: [[440, 1, 8], [1050, 0.55, 10], [2750, 0.18, 12]],
  uw: [[320, 1, 8], [800, 0.55, 10], [2450, 0.18, 12]],
  ah: [[700, 1, 8], [1200, 0.55, 10], [2600, 0.18, 12]],
  er: [[480, 1, 8], [1350, 0.5, 10], [1750, 0.35, 10]],
  schwa: [[500, 1, 7], [1500, 0.45, 9], [2500, 0.15, 10]],
  ay: [[800, 1, 8], [1200, 0.55, 10], [2700, 0.2, 12]],
  aw: [[800, 1, 8], [1200, 0.55, 10], [2700, 0.2, 12]],
  oy: [[600, 1, 8], [900, 0.6, 10], [2750, 0.2, 12]]
};

const MALE_FORMANTS = {
  iy: [[250, 1, 9], [2200, 0.5, 11], [2700, 0.18, 12]],
  ih: [[360, 1, 8], [1700, 0.5, 10], [2300, 0.18, 12]],
  ey: [[330, 1, 8], [1900, 0.5, 10], [2400, 0.18, 12]],
  eh: [[520, 1, 8], [1650, 0.5, 10], [2350, 0.2, 12]],
  ae: [[660, 1, 8], [1600, 0.5, 10], [2400, 0.2, 12]],
  aa: [[730, 1, 8], [1090, 0.55, 10], [2440, 0.18, 12]],
  ao: [[510, 1, 8], [800, 0.6, 10], [2400, 0.18, 12]],
  ow: [[460, 1, 8], [850, 0.6, 10], [2350, 0.18, 12]],
  uh: [[390, 1, 8], [950, 0.55, 10], [2350, 0.16, 12]],
  uw: [[290, 1, 8], [700, 0.55, 10], [2200, 0.16, 12]],
  ah: [[620, 1, 8], [1100, 0.55, 10], [2300, 0.16, 12]],
  er: [[420, 1, 8], [1200, 0.5, 10], [1500, 0.32, 10]],
  schwa: [[450, 1, 7], [1300, 0.45, 9], [2200, 0.14, 10]],
  ay: [[700, 1, 8], [1100, 0.55, 10], [2350, 0.18, 12]],
  aw: [[700, 1, 8], [1100, 0.55, 10], [2350, 0.18, 12]],
  oy: [[520, 1, 8], [820, 0.6, 10], [2350, 0.18, 12]]
};

export function normalizeVoiceSettings(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const voice = VOICE_IDS.includes(source.voice) ? source.voice : DEFAULT_VOICE.voice;
  const choirSize = Math.min(5, Math.max(3, Math.round(Number(source.choirSize) || DEFAULT_VOICE.choirSize)));
  return {
    voice,
    vibrato: clamp01(source.vibrato ?? DEFAULT_VOICE.vibrato),
    breath: clamp01(source.breath ?? DEFAULT_VOICE.breath),
    diction: clamp01(source.diction ?? DEFAULT_VOICE.diction),
    choirSize
  };
}

export function syllableVowels(word, count) {
  return syllablePhonemes(word, count).map(({ token, vowel }) => ({ token, vowel }));
}

export function tuneFormants(formants, fundamental) {
  const f0 = Number(fundamental);
  if (!Number.isFinite(f0) || f0 <= 0 || !Array.isArray(formants) || !formants.length) {
    return formants;
  }
  const first = formants[0];
  const ratio = f0 / Math.max(1, first.frequency);
  if (ratio <= 1) return formants;
  const lift = clampRange(1 + (ratio - 1) * 0.55, 1, 1.32);
  return formants.map((formant, index) =>
    index === 0
      ? { ...formant, frequency: formant.frequency * lift, q: formant.q * 0.9 }
      : formant
  );
}

export function formantsFor(vowel, formantType = "female", shift = 1, fundamental = 0) {
  const key = VOWEL_KEYS.includes(vowel) ? vowel : "schwa";
  const table = formantType === "male" ? MALE_FORMANTS : FEMALE_FORMANTS;
  const scale = clampRange(shift, 0.6, 1.6);
  const base = table[key].map(([frequency, gain, q]) => ({ frequency: frequency * scale, gain, q }));
  const tuned = tuneFormants(base, fundamental);
  if (Number(fundamental) > 520) {
    return [...tuned, { frequency: 3400 * scale, gain: 0.12, q: 10 }];
  }
  return tuned;
}

export function voiceProfile(type) {
  const voice = VOICE_IDS.includes(type) ? type : "female";
  if (voice === "male") {
    return { voice, level: 1, octaveShift: -12, formantType: "male" };
  }
  if (voice === "choir") {
    return { voice, level: 0.58, octaveShift: 0, formantType: "female" };
  }
  if (voice === "blend") {
    return { voice, level: 0.58, octaveShift: 0, formantType: "female", breath: 1.35 };
  }
  return { voice, level: 1, octaveShift: 0, formantType: "female" };
}

export function blendPlan() {
  const level = 0.58 / Math.SQRT2;
  return [
    {
      formantType: "female",
      octaveShift: 0,
      detune: -4,
      pan: -0.18,
      delay: 0,
      level,
      breath: 1.35
    },
    {
      formantType: "female",
      octaveShift: 0,
      detune: 4,
      pan: 0.18,
      delay: 0.006,
      level,
      breath: 1.35
    }
  ];
}

export function choirPlan(size = 4) {
  const count = Math.min(5, Math.max(3, Math.round(Number(size) || 4)));
  const plans = {
    3: [
      { formantType: "female", octaveShift: 0, detune: -7, pan: -0.55, delay: 0 },
      { formantType: "male", octaveShift: -12, detune: 5, pan: 0.55, delay: 0.012 },
      { formantType: "female", octaveShift: 0, detune: 9, pan: 0, delay: 0.006 }
    ],
    4: [
      { formantType: "female", octaveShift: 0, detune: -9, pan: -0.65, delay: 0 },
      { formantType: "female", octaveShift: 0, detune: 7, pan: 0.65, delay: 0.01 },
      { formantType: "male", octaveShift: -12, detune: -4, pan: 0.35, delay: 0.006 },
      { formantType: "male", octaveShift: -12, detune: 11, pan: -0.35, delay: 0.016 }
    ],
    5: [
      { formantType: "female", octaveShift: 0, detune: -10, pan: -0.7, delay: 0 },
      { formantType: "female", octaveShift: 0, detune: -2, pan: -0.25, delay: 0.008 },
      { formantType: "female", octaveShift: 0, detune: 8, pan: 0.25, delay: 0.014 },
      { formantType: "male", octaveShift: -12, detune: 3, pan: 0.7, delay: 0.004 },
      { formantType: "male", octaveShift: -12, detune: 12, pan: 0, delay: 0.02 }
    ]
  };
  const level = 0.55 * Math.sqrt(3 / count);
  return plans[count].map((entry) => ({ level, ...entry }));
}
