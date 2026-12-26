import { PART_ORDER, normalizeBars } from "./composer.js";
import { PRESETS, detectGenres, getPreset } from "./presets.js";
import { SCALES } from "./theory.js";
import { clamp } from "./util.js";
import { VOICE_IDS, normalizeVoiceSettings } from "./voice.js";
import { melodyLockParam as encodeMelodyLock, normalizeMelodyLock, parseMelodyLockParam } from "./melody.js";
import { AI_DEFAULTS, normalizeAiSettings } from "./ai.js";

export const STORAGE_KEY = "softwave:v1";
export const MAX_MEDLEY_GENRES = 15;
export const MAX_BLEND_GENRES = 8;

export const DEFAULT_SETTINGS = Object.freeze({
  prompt: "",
  mode: "instrumental",
  lyrics: "",
  presetId: "lofi",
  medley: [],
  blend: [],
  key: 0,
  scale: "auto",
  tempo: 76,
  bars: 64,
  variation: 0,
  seed: "",
  loop: true,
  master: 0.85,
  smartChord: true,
  voice: "none",
  composeVoice: "female",
  voiceVibrato: 0.35,
  voiceBreath: 0.3,
  voiceDiction: 0.75,
  choirSize: 4,
  guideAutoMuted: false,
  melodyEdits: [],
  melodyLock: null,
  mix: null,
  ai: AI_DEFAULTS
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

export function normalizeBlend(raw) {
  const entries = [];
  const add = (idValue, weightValue) => {
    const id = String(idValue ?? "").trim();
    if (!Object.prototype.hasOwnProperty.call(PRESETS, id)) return;
    const weight = clamp(toNumber(weightValue, 1), 0, 1000);
    if (weight <= 0) return;
    const existing = entries.find((entry) => entry.id === id);
    if (existing) {
      existing.weight += weight;
    } else if (entries.length < MAX_BLEND_GENRES) {
      entries.push({ id, weight });
    }
  };

  if (Array.isArray(raw)) {
    for (const value of raw) {
      if (typeof value === "string") add(value, 1);
      else add(value?.id, value?.weight);
    }
  } else if (typeof raw === "string") {
    for (const part of raw.split(",")) {
      const [id, weight] = part.split(/[~:]/);
      add(id, weight === undefined ? 1 : weight);
    }
  }

  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  if (!total) return [];
  return entries.map((entry) => ({
    id: entry.id,
    weight: Math.round((entry.weight / total) * 1000) / 1000
  }));
}

export function blendParam(blend) {
  const normalized = normalizeBlend(blend);
  if (!normalized.length) return "";
  return normalized.map((entry) => `${entry.id}~${entry.weight}`).join(",");
}

function mixLevel(preset, part) {
  if (part === "vocals") return preset.levels?.vocals ?? 0.6;
  if (part === "harmony") return preset.levels?.harmony ?? 0.28;
  if (part === "chords") return preset.levels?.chords ?? 0.34;
  return preset.levels?.[part] ?? 0.5;
}

export function defaultMix(presetId, medley = [], blend = []) {
  const ids = normalizeMedley(medley);
  const blendEntries = normalizeBlend(blend);
  let presets;
  if (ids.length >= 2) {
    presets = ids.map((id) => ({ preset: getPreset(id), weight: 1 / ids.length }));
  } else if (blendEntries.length) {
    presets = blendEntries.map((entry) => ({
      preset: getPreset(entry.id),
      weight: entry.weight
    }));
  } else {
    presets = [{ preset: getPreset(presetId), weight: 1 }];
  }
  const mix = {};
  for (const part of PART_ORDER) {
    const volume =
      presets.reduce((sum, entry) => sum + mixLevel(entry.preset, part) * entry.weight, 0) /
      presets.reduce((sum, entry) => sum + entry.weight, 0);
    mix[part] = {
      volume: clamp(volume, 0, 1),
      muted: false,
      solo: false
    };
  }
  return mix;
}

export function normalizeMix(raw, presetId, medley = [], blend = []) {
  const base = defaultMix(presetId, medley, blend);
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
  const prompt = String(source.prompt ?? "").slice(0, 280);
  const medley = normalizeMedley(source.medley);
  const blend = normalizeBlend(
    source.blend !== undefined ? source.blend : detectGenres(prompt)
  );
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
    diction: source.voiceDiction,
    choirSize: source.choirSize
  });

  return {
    prompt,
    mode: source.mode === "lyrics" ? "lyrics" : "instrumental",
    lyrics: String(source.lyrics ?? "").slice(0, 4000),
    presetId,
    medley,
    blend,
    key,
    scale,
    tempo,
    bars: finalBars,
    variation,
    seed: String(source.seed ?? "").slice(0, 80),
    loop: source.loop === undefined ? true : Boolean(source.loop),
    master,
    smartChord: source.smartChord === undefined ? true : Boolean(source.smartChord),
    voice: VOICE_IDS.includes(voiceSettings.voice) ? voiceSettings.voice : DEFAULT_SETTINGS.voice,
    composeVoice: ["female", "male", "choir"].includes(source.composeVoice)
      ? source.composeVoice
      : DEFAULT_SETTINGS.composeVoice,
    voiceVibrato: voiceSettings.vibrato,
    voiceBreath: voiceSettings.breath,
    voiceDiction: voiceSettings.diction,
    choirSize: voiceSettings.choirSize,
    guideAutoMuted: Boolean(source.guideAutoMuted),
    ai: normalizeAiSettings(source.ai),
    melodyEdits: normalizeMelodyEdits(source.melodyEdits),
    melodyLock: normalizeMelodyLock(source.melodyLock, {
      key,
      scale,
      presetId,
      medley,
      bars: finalBars
    }),
    mix: normalizeMix(source.mix, presetId, medley, blend)
  };
}

export function activateVoiceMix(settings) {
  const normalized = normalizeSettings(settings);
  if (normalized.voice === "none") return normalized;
  const base = defaultMix(normalized.presetId, normalized.medley, normalized.blend);
  const vocals = normalized.mix.vocals;
  const mix = {};
  for (const part of PART_ORDER) {
    mix[part] = { ...normalized.mix[part], solo: false };
  }
  mix.vocals = {
    volume: vocals.volume > 0.02 ? vocals.volume : base.vocals.volume,
    muted: false,
    solo: false
  };
  return normalizeSettings({ ...normalized, mix });
}

export function applyTextBlend(settings) {
  const normalized = normalizeSettings(settings);
  const hasLyrics = normalized.lyrics.trim().length > 0;
  const wantsBlend = normalized.mode === "lyrics" && hasLyrics;
  if (wantsBlend && normalized.voice === "none") {
    return normalizeSettings({ ...normalized, voice: "blend" });
  }
  if (!wantsBlend && normalized.voice === "blend") {
    return normalizeSettings({ ...normalized, voice: "none" });
  }
  return normalized;
}

export function isAudibleMix(settings) {
  const normalized = normalizeSettings(settings);
  if (normalized.master <= 0.02) return false;
  const mix = normalized.mix;
  const anySolo = PART_ORDER.some((part) => mix[part]?.solo);
  return PART_ORDER.some((part) => {
    const state = mix[part];
    if (!state) return false;
    const audible = !state.muted && (!anySolo || state.solo);
    return audible && state.volume > 0.02;
  });
}

export function ensureAudibleMix(settings) {
  const normalized = normalizeSettings(settings);
  if (isAudibleMix(normalized)) return normalized;
  return normalizeSettings({
    ...normalized,
    master: DEFAULT_SETTINGS.master,
    mix: defaultMix(normalized.presetId, normalized.medley, normalized.blend)
  });
}

export function isSingingWords(settings) {
  const normalized = normalizeSettings(settings);
  return (
    normalized.mode === "lyrics" &&
    normalized.voice !== "none" &&
    normalized.voice !== "blend" &&
    normalized.lyrics.trim().length > 0
  );
}

export function isLeadVoice(voice) {
  return voice === "female" || voice === "male" || voice === "choir";
}

export function autoEnableSinging(settings) {
  const normalized = normalizeSettings(settings);
  if (normalized.mode === "lyrics") return normalized;
  if (!normalized.lyrics.trim()) return normalized;
  if (!isLeadVoice(normalized.voice)) return normalized;
  return activateVoiceMix(normalizeSettings({ ...normalized, mode: "lyrics" }));
}

export function applyGuideAutoMute(settings) {
  const normalized = normalizeSettings(settings);
  const hasLyrics = normalized.lyrics.trim().length > 0;
  const shouldDuck =
    normalized.mode === "lyrics" &&
    normalized.voice !== "none" &&
    normalized.voice !== "blend" &&
    hasLyrics;
  if (shouldDuck) {
    const melody = normalized.mix.melody;
    const duck = !melody.muted && !normalized.guideAutoMuted;
    if (!duck && !melody.solo) return normalized;
    return normalizeSettings({
      ...normalized,
      guideAutoMuted: duck ? true : normalized.guideAutoMuted,
      mix: {
        ...normalized.mix,
        melody: { ...melody, muted: duck ? true : melody.muted, solo: false }
      }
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
    blend: normalized.blend,
    mode: normalized.mode,
    lyrics: normalized.lyrics,
    key: normalized.key,
    scale: normalized.scale === "auto" ? null : normalized.scale,
    tempo: normalized.tempo,
    bars: normalized.bars,
    prompt: normalized.prompt,
    variation: normalized.variation,
    smartChord: normalized.smartChord,
    voice: normalized.voice,
    voiceVibrato: normalized.voiceVibrato,
    voiceBreath: normalized.voiceBreath,
    voiceDiction: normalized.voiceDiction,
    choirSize: normalized.choirSize,
    melodyEdits: normalized.melodyEdits,
    melodyLock: normalized.melodyLock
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
  const blend = blendParam(normalized.blend);
  if (blend) params.set("blend", blend);
  else if (detectGenres(normalized.prompt).length) params.set("blendoff", "1");
  params.set("key", String(normalized.key));
  params.set("scale", normalized.scale);
  params.set("tempo", String(normalized.tempo));
  params.set("bars", String(normalized.bars));
  params.set("variation", String(normalized.variation));
  if (!normalized.smartChord) params.set("chords", "0");
  params.set("voice", normalized.voice);
  params.set("vibrato", normalized.voiceVibrato.toFixed(2));
  params.set("breath", normalized.voiceBreath.toFixed(2));
  params.set("diction", normalized.voiceDiction.toFixed(2));
  params.set("choir", String(normalized.choirSize));
  const melody = melodyEditsParam(normalized.melodyEdits);
  if (melody) params.set("mel", melody);
  const fit = encodeMelodyLock(normalized.melodyLock);
  if (fit) params.set("fit", fit);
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
  if (params.has("blend")) {
    partial.blend = params.get("blend");
    found = true;
  } else if (params.has("blendoff")) {
    partial.blend = [];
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
  if (params.has("chords")) {
    partial.smartChord = params.get("chords") !== "0";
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
  if (params.has("diction")) {
    partial.voiceDiction = params.get("diction");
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
  if (params.has("fit")) {
    partial.melodyLock = parseMelodyLockParam(params.get("fit"));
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
