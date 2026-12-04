const clamp01 = (value) => Math.min(1, Math.max(0, Number(value) || 0));

export const VOWEL_KEYS = ["a", "e", "i", "o", "u", "schwa"];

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

const DIGRAPHS = [
  ["tch", ["ch"]],
  ["dge", ["j"]],
  ["sch", ["s", "k"]],
  ["sh", ["sh"]],
  ["ch", ["ch"]],
  ["th", ["th"]],
  ["ph", ["f"]],
  ["wh", ["w"]],
  ["ck", ["k"]],
  ["qu", ["k", "w"]],
  ["ng", ["ng"]],
  ["kn", ["n"]],
  ["wr", ["r"]],
  ["gn", ["n"]],
  ["gh", ["g"]]
];

const SINGLE_CONSONANTS = {
  b: ["b"],
  c: ["k"],
  d: ["d"],
  f: ["f"],
  g: ["g"],
  h: ["h"],
  j: ["j"],
  k: ["k"],
  l: ["l"],
  m: ["m"],
  n: ["n"],
  p: ["p"],
  q: ["k"],
  r: ["r"],
  s: ["s"],
  t: ["t"],
  v: ["v"],
  w: ["w"],
  x: ["k", "s"],
  y: ["y"],
  z: ["z"]
};

const ONSET_CLUSTERS = new Set([
  "bl",
  "br",
  "ch",
  "cl",
  "cr",
  "dr",
  "dw",
  "fl",
  "fr",
  "gl",
  "gr",
  "gw",
  "kl",
  "kn",
  "kr",
  "kw",
  "ph",
  "pl",
  "pr",
  "sch",
  "scr",
  "shr",
  "sh",
  "sk",
  "skr",
  "skw",
  "sl",
  "sm",
  "sn",
  "sp",
  "spl",
  "spr",
  "st",
  "str",
  "sw",
  "th",
  "thr",
  "tr",
  "tw",
  "wh"
]);

export const CONSONANT_PROFILES = {
  p: { kind: "plosive", center: 900, q: 0.9, gain: 0.34, duration: 0.014, voiced: false },
  b: { kind: "plosive", center: 900, q: 0.9, gain: 0.3, duration: 0.014, voiced: true },
  t: { kind: "plosive", center: 3200, q: 0.9, gain: 0.32, duration: 0.013, voiced: false },
  d: { kind: "plosive", center: 2500, q: 0.9, gain: 0.28, duration: 0.013, voiced: true },
  k: { kind: "plosive", center: 1800, q: 0.8, gain: 0.3, duration: 0.015, voiced: false },
  g: { kind: "plosive", center: 1800, q: 0.8, gain: 0.26, duration: 0.015, voiced: true },
  f: { kind: "fricative", center: 5000, q: 0.7, gain: 0.18, duration: 0.07, voiced: false },
  v: { kind: "fricative", center: 4500, q: 0.7, gain: 0.16, duration: 0.07, voiced: true },
  s: { kind: "fricative", center: 6500, q: 0.8, gain: 0.16, duration: 0.08, voiced: false },
  z: { kind: "fricative", center: 6000, q: 0.8, gain: 0.14, duration: 0.08, voiced: true },
  sh: { kind: "fricative", center: 3000, q: 0.7, gain: 0.18, duration: 0.08, voiced: false },
  zh: { kind: "fricative", center: 2800, q: 0.7, gain: 0.16, duration: 0.08, voiced: true },
  th: { kind: "fricative", center: 5000, q: 0.6, gain: 0.14, duration: 0.06, voiced: false },
  dh: { kind: "fricative", center: 4500, q: 0.6, gain: 0.12, duration: 0.06, voiced: true },
  h: { kind: "fricative", center: 1400, q: 0.5, gain: 0.12, duration: 0.06, voiced: false },
  x: { kind: "fricative", center: 2000, q: 0.8, gain: 0.15, duration: 0.06, voiced: false },
  ch: { kind: "affricate", center: 3500, q: 0.8, gain: 0.2, duration: 0.07, voiced: false },
  j: { kind: "affricate", center: 3000, q: 0.8, gain: 0.18, duration: 0.07, voiced: true },
  m: { kind: "nasal", center: 260, q: 1.4, gain: 0.16, duration: 0.05, voiced: true },
  n: { kind: "nasal", center: 320, q: 1.2, gain: 0.14, duration: 0.045, voiced: true },
  ng: { kind: "nasal", center: 280, q: 1.2, gain: 0.13, duration: 0.045, voiced: true },
  l: { kind: "liquid", center: 900, q: 1.1, gain: 0.12, duration: 0.045, voiced: true },
  r: { kind: "liquid", center: 1200, q: 1, gain: 0.12, duration: 0.045, voiced: true },
  w: { kind: "glide", center: 700, q: 0.9, gain: 0.1, duration: 0.04, voiced: true },
  y: { kind: "glide", center: 1800, q: 0.9, gain: 0.1, duration: 0.04, voiced: true }
};

export const CONSONANT_KEYS = Object.keys(CONSONANT_PROFILES);

export function stripAccents(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function vowelKeyForGroup(group) {
  const text = String(group ?? "").toLowerCase();
  if (!text) return "schwa";
  for (const [pattern, vowel] of VOWEL_PATTERNS) {
    if (text.startsWith(pattern)) return vowel;
  }
  return "schwa";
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

function normalizeWord(word) {
  return stripAccents(word)
    .replace(/[^a-z-]/g, "")
    .replace(/ij/g, "ei")
    .replace(/qu/g, "kw");
}

function pushUnique(keys, key) {
  if (!key) return;
  if (keys[keys.length - 1] === key) return;
  keys.push(key);
}

export function consonantKeysFor(segment) {
  const text = stripAccents(segment).replace(/[^a-z]/g, "");
  const keys = [];
  let index = 0;
  while (index < text.length) {
    const rest = text.slice(index);
    const digraph = DIGRAPHS.find(([pattern]) => rest.startsWith(pattern));
    if (digraph) {
      for (const key of digraph[1]) pushUnique(keys, key);
      index += digraph[0].length;
      continue;
    }
    const letter = text[index];
    if (letter === "c") {
      const next = text[index + 1] || "";
      const soft = /[eiy]/.test(next);
      pushUnique(keys, soft ? "s" : "k");
      index += 1;
      continue;
    }
    if (letter === "g") {
      const next = text[index + 1] || "";
      pushUnique(keys, /[ei]/.test(next) ? "j" : "g");
      index += 1;
      continue;
    }
    for (const key of SINGLE_CONSONANTS[letter] || []) pushUnique(keys, key);
    index += 1;
  }
  return keys;
}

function splitCluster(segment) {
  const text = stripAccents(segment).replace(/[^a-z]/g, "");
  if (!text) return { coda: [], onset: [] };
  if (text.length === 1) return { coda: [], onset: consonantKeysFor(text) };
  if (text.length === 2 && text[0] === text[1]) {
    return {
      coda: consonantKeysFor(text[0]),
      onset: consonantKeysFor(text[1])
    };
  }
  if (text.length === 2 && (ONSET_CLUSTERS.has(text) || consonantKeysFor(text).length <= 1)) {
    return { coda: [], onset: consonantKeysFor(text) };
  }
  for (const size of [3, 2]) {
    if (text.length > size) {
      const suffix = text.slice(-size);
      if (ONSET_CLUSTERS.has(suffix)) {
        return {
          coda: consonantKeysFor(text.slice(0, -size)),
          onset: consonantKeysFor(suffix)
        };
      }
    }
  }
  return {
    coda: consonantKeysFor(text.slice(0, -1)),
    onset: consonantKeysFor(text.slice(-1))
  };
}

function phonemizePart(part) {
  const text = normalizeWord(part).replace(/-/g, "");
  if (!text) return [];
  const matches = Array.from(text.matchAll(/[aeiouy]+/g));
  if (!matches.length) {
    return [
      {
        token: "",
        vowel: "schwa",
        onset: consonantKeysFor(text),
        coda: []
      }
    ];
  }
  const syllables = [];
  const leading = text.slice(0, matches[0].index);
  let pendingOnset = consonantKeysFor(leading);

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const next = matches[index + 1];
    const token = match[0];
    const after = text.slice(match.index + token.length, next ? next.index : text.length);
    let coda = [];
    let onset = [];
    if (next) {
      const split = splitCluster(after);
      coda = split.coda;
      onset = split.onset;
    } else {
      coda = consonantKeysFor(after);
    }
    syllables.push({
      token,
      vowel: vowelKeyForGroup(token),
      onset: pendingOnset,
      coda
    });
    pendingOnset = onset;
  }

  return syllables;
}

function mergeToCount(syllables, count) {
  if (count <= 0) return [];
  if (syllables.length <= count) return syllables;
  const merged = [];
  for (let index = 0; index < count; index += 1) {
    const start = Math.floor((index * syllables.length) / count);
    const end = Math.max(start + 1, Math.floor(((index + 1) * syllables.length) / count));
    const bucket = syllables.slice(start, end);
    const last = bucket[bucket.length - 1];
    const middle = bucket.slice(0, -1).flatMap((entry) => entry.coda);
    merged.push({
      token: last.token,
      vowel: last.vowel,
      onset: bucket[0].onset,
      coda: [...middle, ...last.coda]
    });
  }
  return merged;
}

export function phonemizeWord(word) {
  const parts = String(word ?? "")
    .split("-")
    .map(phonemizePart)
    .flat();
  return parts;
}

export function syllablePhonemes(word, count) {
  const total = Math.max(0, Math.floor(Number(count) || 0));
  if (!total) return [];
  const detected = phonemizeWord(word);
  if (!detected.length) {
    return Array.from({ length: total }, () => ({
      token: "",
      vowel: "schwa",
      onset: [],
      coda: []
    }));
  }
  if (detected.length === total) return detected;
  if (detected.length > total) return mergeToCount(detected, total);
  const last = detected[detected.length - 1];
  const padded = detected.slice();
  while (padded.length < total) {
    padded.push({
      token: last.token,
      vowel: last.vowel,
      onset: [],
      coda: []
    });
  }
  return padded;
}

export function consonantProfile(key, formantType = "female") {
  const base = CONSONANT_PROFILES[key] || CONSONANT_PROFILES.h;
  const shift = formantType === "male" ? 0.86 : 1;
  return {
    ...base,
    center: Math.max(80, Math.round(base.center * shift)),
    gain: clamp01(base.gain * (formantType === "male" ? 1.08 : 1))
  };
}
