import { PART_ORDER, normalizeBars } from "./composer.js";
import { PRESETS, getPreset } from "./presets.js";
import { SCALES } from "./theory.js";
import { clamp } from "./util.js";
import { VOICE_IDS, normalizeVoiceSettings } from "./voice.js";

export const STORAGE_KEY = "softwave:v1";
export const MAX_MEDLEY_GENRES = 15;

export const DEFAULT_SETTINGS = Object.freeze({
  prompt: "",
  mode: "instrumental",
  lyrics: "",
  presetId: "lofi",
  medley: [],
  key: 0,
  scale: "auto",
  tempo: 76,
  bars: 32,
  variation: 0,
  seed: "",
  loop: true,
  master: 0.85,
  voice: "none",
  voiceVibrato: 0.35,
  voiceBreath: 0.3,
  choirSize: 4,
  guideAutoMuted: false,
  melodyEdits: [],
  mix: null
});

const MAX_MELODY_EDITS = 512;
const MAX_MELODY_STEP = 12;

function toNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function requiredMedleyBars(count) {
  const genres = clamp(Math.floor(Number(count) || 0), 0, MAX_MEDLEY_GENRES);
  if (genres < 2) return 0;
  return Math.min(128, 8 + genres * 8);
}

export function normalizeMedley(raw) {
  const out = [];
  const add = (value) => {
    const id = String(value ?? "").trim();
    if (!Object.prototype.hasOwnProperty.call(PRESETS, id)) return;
    if (out.includes(id) || out.length >= MAX_MEDLEY_GENRES) return;
    out.push(id);
  };
  if (Array.isArray(raw)) {
    for (const value of raw) add(value);
  } else if (typeof raw === "string") {
    for (const value of raw.split(",")) add(value);
  }
  return out;
}

function mixLevel(preset, part) {
  return preset.levels?.[part] ?? (part === "vocals" ? 0.48 : 0.5);
}

export function defaultMix(presetId, medley = []) {
  const ids = normalizeMedley(medley);
  const presets = ids.length >= 2 ? ids.map((id) => getPreset(id)) : [getPreset(presetId)];
  const mix = {};
  for (const part of PART_ORDER) {
    const volume =
      presets.reduce((sum, preset) => sum + mixLevel(preset, part), 0) / presets.length;
    mix[part] = {
      volume: clamp(volume, 0, 1),
      muted: false,
      solo: false
    };
  }
  return mix;
}

export function normalizeMix(raw, presetId, medley = []) {
  const base = defaultMix(presetId, medley);
  if (!raw || typeof raw !== "object") return base;
  for (const part of PART_ORDER) {
    const entry = raw[part];
    if (!entry || typeof entry !== "object") continue;
    base[part] = {
      volume: clamp(toNumber(entry.volume, base[part].volume), 0, 1),
      muted: Boolean(entry.muted),
      solo: Boolean(entry.solo)
    };
  }
  return base;
}

export function normalizeMelodyEdits(raw, max = MAX_MELODY_EDITS) {
  const limit = Math.max(0, Math.min(MAX_MELODY_EDITS, Math.floor(Number(max) || MAX_MELODY_EDITS)));
  const out = [];
  if (Array.isArray(raw)) {
    for (let index = 0; index < Math.min(raw.length, limit); index += 1) {
      out[index] = clamp(
        Math.round(toNumber(raw[index], 0)),
        -MAX_MELODY_STEP,
        MAX_MELODY_STEP
      );
    }
  } else if (raw && typeof raw === "object") {
    for (const [key, value] of Object.entries(raw)) {
      const index = Math.floor(Number(key));
      if (!Number.isInteger(index) || index < 0 || index >= limit) continue;
      out[index] = clamp(
        Math.round(toNumber(value, 0)),
        -MAX_MELODY_STEP,
        MAX_MELODY_STEP
      );
    }
    for (let index = 0; index < out.length; index += 1) {
      if (!Number.isFinite(out[index])) out[index] = 0;
    }
  }
  while (out.length && out[out.length - 1] === 0) out.pop();
  return out;
}

export function melodyEditsParam(edits) {
  const normalized = normalizeMelodyEdits(edits);
  const parts = [];
  for (let index = 0; index < normalized.length; index += 1) {
    if (normalized[index]) parts.push(`${index}.${normalized[index]}`);
  }
  return parts.join("~");
}

export function parseMelodyEdits(value) {
  if (!value) return [];
  const out = [];
  for (const part of String(value).split("~")) {
    const [indexText, deltaText] = part.split(".");
    const index = Number(indexText);
    const delta = Number(deltaText);
    if (!Number.isInteger(index) || index < 0 || !Number.isFinite(delta)) continue;
    if (index >= MAX_MELODY_EDITS) continue;
    out[index] = clamp(Math.round(delta), -MAX_MELODY_STEP, MAX_MELODY_STEP);
  }
  return normalizeMelodyEdits(out);
}

export function normalizeSettings(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const medley = normalizeMedley(source.medley);
  const presetId = medley.length
    ? medley[0]
    : Object.prototype.hasOwnProperty.call(PRESETS, source.presetId)
      ? source.presetId
      : "lofi";
  const preset = getPreset(presetId);
  const scale =
    source.scale === "auto" || Object.prototype.hasOwnProperty.call(SCALES, source.scale)
      ? source.scale
      : "auto";

  const tempo = clamp(Math.round(toNumber(source.tempo, preset.tempo)), 40, 200);
  const key = ((Math.round(toNumber(source.key, 0)) % 12) + 12) % 12;
  const bars = normalizeBars(toNumber(source.bars, DEFAULT_SETTINGS.bars));
  const minimumBars = requiredMedleyBars(medley.length);
  const finalBars = minimumBars ? Math.max(bars, minimumBars) : bars;
  const variation = clamp(Math.round(toNumber(source.variation, 0)), 0, 9999);
  const master = clamp(toNumber(source.master, DEFAULT_SETTINGS.master), 0, 1);
  const voiceSettings = normalizeVoiceSettings({
    voice: source.voice ?? DEFAULT_SETTINGS.voice,
    vibrato: source.voiceVibrato,
    breath: source.voiceBreath,
    choirSize: source.choirSize
  });

  return {
    prompt: String(source.prompt ?? "").slice(0, 280),
    mode: source.mode === "lyrics" ? "lyrics" : "instrumental",
    lyrics: String(source.lyrics ?? "").slice(0, 2000),
    presetId,
    medley,
    key,
    scale,
    tempo,
    bars: finalBars,
    variation,
    seed: String(source.seed ?? "").slice(0, 80),
    loop: source.loop === undefined ? true : Boolean(source.loop),
    master,
    voice: VOICE_IDS.includes(voiceSettings.voice) ? voiceSettings.voice : DEFAULT_SETTINGS.voice,
    voiceVibrato: voiceSettings.vibrato,
    voiceBreath: voiceSettings.breath,
    choirSize: voiceSettings.choirSize,
    guideAutoMuted: Boolean(source.guideAutoMuted),
    melodyEdits: normalizeMelodyEdits(source.melodyEdits),
    mix: normalizeMix(source.mix, presetId, medley)
  };
}

export function applyGuideAutoMute(settings) {
  const normalized = normalizeSettings(settings);
  const hasLyrics = normalized.lyrics.trim().length > 0;
  const shouldDuck = normalized.mode === "lyrics" && normalized.voice !== "none" && hasLyrics;
  if (shouldDuck) {
    if (normalized.guideAutoMuted || normalized.mix.melody.muted) return normalized;
    return normalizeSettings({
      ...normalized,
      guideAutoMuted: true,
      mix: { ...normalized.mix, melody: { ...normalized.mix.melody, muted: true } }
    });
  }
  if (normalized.guideAutoMuted) {
    return normalizeSettings({
      ...normalized,
      guideAutoMuted: false,
      mix: { ...normalized.mix, melody: { ...normalized.mix.melody, muted: false } }
    });
  }
  return normalized;
}

export function deriveSeed(settings) {
  const custom = String(settings?.seed ?? "").trim();
  if (custom) return custom;
  const prompt = String(settings?.prompt ?? "").trim();
  return prompt || "softwave";
}

export function arrangementOptions(settings) {
  const normalized = normalizeSettings(settings);
  return {
    seed: deriveSeed(normalized),
    presetId: normalized.presetId,
    medley: normalized.medley,
    mode: normalized.mode,
    lyrics: normalized.lyrics,
    key: normalized.key,
    scale: normalized.scale === "auto" ? null : normalized.scale,
    tempo: normalized.tempo,
    bars: normalized.bars,
    prompt: normalized.prompt,
    variation: normalized.variation,
    voice: normalized.voice,
    voiceVibrato: normalized.voiceVibrato,
    voiceBreath: normalized.voiceBreath,
    choirSize: normalized.choirSize,
    melodyEdits: normalized.melodyEdits
  };
}

function getStore(store) {
  if (store !== undefined) return store;
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadSettings(store) {
  const target = getStore(store);
  if (!target) return normalizeSettings();
  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return normalizeSettings();
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return normalizeSettings();
  }
}

export function saveSettings(settings, store) {
  const target = getStore(store);
  if (!target) return false;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(normalizeSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

export function encodeHash(settings) {
  const normalized = normalizeSettings(settings);
  const params = new URLSearchParams();
  params.set("prompt", normalized.prompt);
  params.set("seed", normalized.seed);
  params.set("mode", normalized.mode);
  if (normalized.lyrics) params.set("lyrics", normalized.lyrics);
  params.set("preset", normalized.presetId);
  if (normalized.medley.length >= 2) params.set("medley", normalized.medley.join(","));
  params.set("key", String(normalized.key));
  params.set("scale", normalized.scale);
  params.set("tempo", String(normalized.tempo));
  params.set("bars", String(normalized.bars));
  params.set("variation", String(normalized.variation));
  params.set("voice", normalized.voice);
  params.set("vibrato", normalized.voiceVibrato.toFixed(2));
  params.set("breath", normalized.voiceBreath.toFixed(2));
  params.set("choir", String(normalized.choirSize));
  const melody = melodyEditsParam(normalized.melodyEdits);
  if (melody) params.set("mel", melody);
  return params.toString();
}

export function decodeHash(hash) {
  const text = String(hash ?? "").replace(/^#/, "");
  if (!text) return null;
  let params;
  try {
    params = new URLSearchParams(text);
  } catch {
    return null;
  }

  const partial = {};
  let found = false;

  if (params.has("prompt")) {
    partial.prompt = params.get("prompt");
    found = true;
  }
  if (params.has("mode")) {
    partial.mode = params.get("mode");
    found = true;
  }
  if (params.has("lyrics")) {
    partial.lyrics = params.get("lyrics");
    found = true;
  }
  if (params.has("preset")) {
    partial.presetId = params.get("preset");
    found = true;
  }
  if (params.has("medley")) {
    partial.medley = params.get("medley");
    found = true;
  }
  if (params.has("key")) {
    partial.key = params.get("key");
    found = true;
  }
  if (params.has("scale")) {
    partial.scale = params.get("scale");
    found = true;
  }
  if (params.has("tempo")) {
    partial.tempo = params.get("tempo");
    found = true;
  }
  if (params.has("bars")) {
    partial.bars = params.get("bars");
    found = true;
  }
  if (params.has("variation")) {
    partial.variation = params.get("variation");
    found = true;
  }
  if (params.has("seed")) {
    partial.seed = params.get("seed");
    found = true;
  }
  if (params.has("voice")) {
    partial.voice = params.get("voice");
    found = true;
  }
  if (params.has("vibrato")) {
    partial.voiceVibrato = params.get("vibrato");
    found = true;
  }
  if (params.has("breath")) {
    partial.voiceBreath = params.get("breath");
    found = true;
  }
  if (params.has("choir")) {
    partial.choirSize = params.get("choir");
    found = true;
  }
  if (params.has("mel")) {
    partial.melodyEdits = parseMelodyEdits(params.get("mel"));
    found = true;
  }
  if (params.has("loop")) {
    partial.loop = params.get("loop") !== "0";
    found = true;
  }
  if (params.has("master")) {
    partial.master = params.get("master");
    found = true;
  }

  if (!found) return null;
  return partial;
}
