const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

export const VOICE_IDS = ["none", "female", "male", "choir"];

export const VOICE_LABELS = {
  none: "No vocals",
  female: "Soft female",
  male: "Male voice",
  choir: "Choir"
};

export const VOWEL_KEYS = ["a", "e", "i", "o", "u", "schwa"];

export const DEFAULT_VOICE = Object.freeze({
  voice: "female",
  vibrato: 0.35,
  breath: 0.3,
  choirSize: 4
});

const FEMALE_FORMANTS = {
  a: [[800, 1, 8], [1150, 0.55, 10], [2900, 0.25, 12]],
  e: [[500, 1, 8], [1800, 0.5, 10], [2600, 0.22, 12]],
  i: [[350, 1, 9], [2300, 0.45, 11], [3000, 0.2, 12]],
  o: [[500, 1, 8], [900, 0.6, 10], [2600, 0.2, 12]],
  u: [[350, 1, 8], [700, 0.55, 10], [2500, 0.18, 12]],
  schwa: [[500, 1, 7], [1500, 0.45, 9], [2500, 0.15, 10]]
};

const MALE_FORMANTS = {
  a: [[650, 1, 7], [1000, 0.55, 9], [2500, 0.22, 12]],
  e: [[420, 1, 8], [1550, 0.5, 10], [2300, 0.2, 12]],
  i: [[300, 1, 9], [2000, 0.45, 11], [2600, 0.18, 12]],
  o: [[430, 1, 8], [800, 0.6, 10], [2300, 0.18, 12]],
  u: [[300, 1, 8], [620, 0.55, 10], [2200, 0.16, 12]],
  schwa: [[450, 1, 7], [1300, 0.45, 9], [2200, 0.14, 10]]
};

const VOWEL_PATTERNS = [
  ["ooi", "o"],
  ["aai", "a"],
  ["oei", "u"],
  ["eeu", "e"],
  ["eau", "o"],
  ["ieu", "u"],
  ["oeu", "u"],
  ["ij", "e"],
  ["ei", "e"],
  ["ui", "u"],
  ["oe", "u"],
  ["eu", "u"],
  ["ou", "o"],
  ["au", "o"],
  ["ai", "e"],
  ["ay", "e"],
  ["oy", "o"],
  ["ie", "i"],
  ["aa", "a"],
  ["ee", "e"],
  ["oo", "o"],
  ["uu", "u"],
  ["y", "i"],
  ["a", "a"],
  ["e", "e"],
  ["i", "i"],
  ["o", "o"],
  ["u", "u"]
];

export function normalizeVoiceSettings(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const voice = VOICE_IDS.includes(source.voice) ? source.voice : DEFAULT_VOICE.voice;
  const choirSize = Math.min(5, Math.max(3, Math.round(Number(source.choirSize) || DEFAULT_VOICE.choirSize)));
  return {
    voice,
    vibrato: clamp01(source.vibrato ?? DEFAULT_VOICE.vibrato),
    breath: clamp01(source.breath ?? DEFAULT_VOICE.breath),
    choirSize
  };
}

export function vowelKeyForGroup(group) {
  const text = String(group ?? "").toLowerCase();
  if (!text) return "schwa";
  for (const [pattern, vowel] of VOWEL_PATTERNS) {
    if (text.startsWith(pattern)) return vowel;
  }
  return "schwa";
}

function stripAccents(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function splitVowelGroups(word) {
  const clean = stripAccents(word)
    .replace(/[^a-z-]/g, "")
    .replace(/ij/g, "ei");
  const groups = [];
  for (const part of clean.split("-")) {
    const matches = part.match(/[aeiouy]+/g);
    if (matches) groups.push(...matches);
  }
  return groups;
}

export function syllableVowels(word, count) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (!total) return [];
  const groups = splitVowelGroups(word);
  const tokens = [];
  for (let index = 0; index < total; index += 1) {
    const token = groups[index] ?? groups[groups.length - 1] ?? "";
    tokens.push({
      token,
      vowel: token ? vowelKeyForGroup(token) : "schwa"
    });
  }
  return tokens;
}

export function formantsFor(vowel, formantType = "female") {
  const key = VOWEL_KEYS.includes(vowel) ? vowel : "schwa";
  const table = formantType === "male" ? MALE_FORMANTS : FEMALE_FORMANTS;
  return table[key].map(([frequency, gain, q]) => ({ frequency, gain, q }));
}

export function voiceProfile(type) {
  const voice = VOICE_IDS.includes(type) ? type : "female";
  if (voice === "male") {
    return { voice, level: 1, octaveShift: -12, formantType: "male" };
  }
  if (voice === "choir") {
    return { voice, level: 0.58, octaveShift: 0, formantType: "female" };
  }
  return { voice, level: 1, octaveShift: 0, formantType: "female" };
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
