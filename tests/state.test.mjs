import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  activateVoiceMix,
  applyGuideAutoMute,
  applyTextBlend,
  arrangementOptions,
  autoEnableSinging,
  decodeHash,
  defaultMix,
  deriveSeed,
  encodeHash,
  ensureAudibleMix,
  isAudibleMix,
  isLeadVoice,
  isSingingWords,
  loadSettings,
  melodyEditsParam,
  normalizeMelodyEdits,
  normalizeMix,
  normalizeSettings,
  parseMelodyEdits,
  saveSettings
} from "../assets/js/state.js";
import { PART_ORDER } from "../assets/js/composer.js";
import { melodyLockContext, melodyLockFromNotes } from "../assets/js/melody.js";

function memoryStore() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    }
  };
}

test("normalizeSettings clamps and repairs values", () => {
  const settings = normalizeSettings({
    prompt: "x".repeat(400),
    presetId: "not-real",
    key: 13,
    scale: "not-a-scale",
    tempo: 500,
    bars: 10,
    variation: -3,
    seed: "s".repeat(200),
    loop: false,
    master: 2,
    mix: { pad: { volume: 5, muted: 1, solo: 0 } }
  });
  assert.equal(settings.prompt.length, 280);
  assert.equal(settings.presetId, "lofi");
  assert.equal(settings.key, 1);
  assert.equal(settings.scale, "auto");
  assert.equal(settings.tempo, 200);
  assert.equal(settings.bars, 12);
  assert.equal(settings.variation, 0);
  assert.equal(settings.seed.length, 80);
  assert.equal(settings.loop, false);
  assert.equal(settings.master, 1);
  assert.equal(settings.mix.pad.volume, 1);
  assert.equal(settings.mix.pad.muted, true);
  assert.equal(settings.mix.pad.solo, false);
});

test("normalizeSettings defaults are stable", () => {
  const settings = normalizeSettings();
  assert.equal(settings.presetId, DEFAULT_SETTINGS.presetId);
  assert.equal(settings.mode, "instrumental");
  assert.equal(settings.lyrics, "");
  assert.equal(settings.tempo, DEFAULT_SETTINGS.tempo);
  assert.equal(settings.bars, DEFAULT_SETTINGS.bars);
  assert.equal(settings.loop, true);
  assert.equal(settings.master, 0.85);
  assert.equal(settings.voice, "none");
  assert.equal(settings.voiceVibrato, 0.35);
  assert.equal(settings.voiceBreath, 0.3);
  assert.equal(settings.choirSize, 4);
});

test("a lead voice with words repairs instrumental mode", () => {
  const repaired = autoEnableSinging({
    mode: "instrumental",
    lyrics: "one two three",
    voice: "male"
  });
  assert.equal(repaired.mode, "lyrics");
  assert.equal(repaired.voice, "male");

  assert.equal(
    autoEnableSinging({ mode: "instrumental", lyrics: "", voice: "male" }).mode,
    "instrumental"
  );
  assert.equal(
    autoEnableSinging({ mode: "instrumental", lyrics: "one two", voice: "none" }).mode,
    "instrumental"
  );
  assert.equal(
    autoEnableSinging({ mode: "instrumental", lyrics: "one two", voice: "blend" }).mode,
    "instrumental"
  );
  assert.equal(
    autoEnableSinging({ mode: "lyrics", lyrics: "one two", voice: "female" }).mode,
    "lyrics"
  );

  const muted = autoEnableSinging({
    mode: "instrumental",
    lyrics: "one two",
    voice: "female",
    mix: { vocals: { volume: 0, muted: true, solo: false } }
  });
  assert.equal(muted.mode, "lyrics");
  assert.equal(muted.mix.vocals.muted, false);
  assert.ok(muted.mix.vocals.volume > 0.02);
});

test("lyrics mode stays silent until a voice is chosen", () => {
  const guide = normalizeSettings({ mode: "lyrics", lyrics: "one line here" });
  assert.equal(guide.mode, "lyrics");
  assert.equal(guide.voice, "none");
});

test("normalizeSettings repairs voice controls", () => {
  const settings = normalizeSettings({
    voice: "choir",
    voiceVibrato: 7,
    voiceBreath: -2,
    voiceDiction: 9,
    choirSize: 12
  });
  assert.equal(settings.voice, "choir");
  assert.equal(settings.voiceVibrato, 1);
  assert.equal(settings.voiceBreath, 0);
  assert.equal(settings.voiceDiction, 1);
  assert.equal(settings.choirSize, 5);
  assert.equal(normalizeSettings({ voiceDiction: -3 }).voiceDiction, 0);
  assert.equal(normalizeSettings().voiceDiction, 0.75);
  assert.equal(normalizeSettings({ voice: "robot" }).voice, "none");
});

test("normalizeSettings validates lyrics mode and caps lyrics", () => {
  const settings = normalizeSettings({
    mode: "lyrics",
    lyrics: "x".repeat(5000)
  });
  assert.equal(settings.mode, "lyrics");
  assert.equal(settings.lyrics.length, 4000);

  assert.equal(normalizeSettings({ mode: "nonsense" }).mode, "instrumental");
});

test("guideAutoMuted persists locally but stays out of share links", () => {
  const settings = normalizeSettings({ guideAutoMuted: true });
  assert.equal(settings.guideAutoMuted, true);
  assert.equal(normalizeSettings({ guideAutoMuted: "yes" }).guideAutoMuted, true);
  assert.equal(normalizeSettings().guideAutoMuted, false);

  const store = memoryStore();
  assert.equal(saveSettings(settings, store), true);
  assert.equal(loadSettings(store).guideAutoMuted, true);

  const decoded = decodeHash(`#${encodeHash(settings)}`);
  assert.equal(decoded.guideAutoMuted, undefined);
});

test("AI settings normalize, persist locally and stay out of share links", () => {
  const defaults = normalizeSettings();
  assert.equal(defaults.ai.baseUrl, "https://api.openai.com/v1");
  assert.equal(defaults.ai.model, "gpt-4o-mini");
  assert.equal(defaults.ai.apiKey, "");

  const settings = normalizeSettings({
    prompt: "rainy night",
    ai: {
      baseUrl: "http://localhost:11434/v1/chat/completions/",
      model: "  llama3.1  ",
      apiKey: "sk-super-secret"
    }
  });
  assert.equal(settings.ai.baseUrl, "http://localhost:11434/v1");
  assert.equal(settings.ai.model, "llama3.1");
  assert.equal(settings.ai.apiKey, "sk-super-secret");

  const store = memoryStore();
  assert.equal(saveSettings(settings, store), true);
  const loaded = loadSettings(store);
  assert.deepEqual(loaded.ai, settings.ai);

  const hash = encodeHash(settings);
  assert.equal(hash.includes("sk-super-secret"), false);
  assert.equal(hash.includes("localhost"), false);
  assert.equal(hash.includes("llama"), false);
  const decoded = decodeHash(`#${hash}`);
  assert.equal(decoded.ai, undefined);
  assert.equal(decodeHash(`#prompt=rain&ai=evil&apiKey=leak`).ai, undefined);

  const repaired = normalizeSettings({
    ai: { baseUrl: "javascript:alert(1)", model: "m".repeat(200), apiKey: "k".repeat(500) }
  });
  assert.equal(repaired.ai.baseUrl, "https://api.openai.com/v1");
  assert.equal(repaired.ai.model.length, 80);
  assert.equal(repaired.ai.apiKey.length, 200);
});

test("applyGuideAutoMute ducks the melody only while a voice sings lyrics", () => {
  const base = normalizeSettings({ presetId: "lofi", lyrics: "one two three" });
  const sung = applyGuideAutoMute({ ...base, mode: "lyrics", voice: "choir" });
  assert.equal(sung.guideAutoMuted, true);
  assert.equal(sung.mix.melody.muted, true);

  const restored = applyGuideAutoMute({ ...sung, voice: "none" });
  assert.equal(restored.guideAutoMuted, false);
  assert.equal(restored.mix.melody.muted, false);

  const instrumental = applyGuideAutoMute({ ...sung, mode: "instrumental" });
  assert.equal(instrumental.guideAutoMuted, false);
  assert.equal(instrumental.mix.melody.muted, false);

  const empty = applyGuideAutoMute({ ...base, lyrics: "", mode: "lyrics", voice: "male" });
  assert.equal(empty.guideAutoMuted, false);
  assert.equal(empty.mix.melody.muted, false);

  const manual = applyGuideAutoMute({
    ...base,
    mode: "lyrics",
    voice: "male",
    mix: { ...base.mix, melody: { ...base.mix.melody, muted: true } }
  });
  assert.equal(manual.guideAutoMuted, false);
  assert.equal(manual.mix.melody.muted, true);

  const soloed = applyGuideAutoMute({
    ...base,
    mode: "lyrics",
    voice: "male",
    mix: { ...base.mix, melody: { ...base.mix.melody, solo: true } }
  });
  assert.equal(soloed.guideAutoMuted, true);
  assert.equal(soloed.mix.melody.muted, true);
  assert.equal(soloed.mix.melody.solo, false);

  const manualSolo = applyGuideAutoMute({
    ...base,
    mode: "lyrics",
    voice: "male",
    mix: { ...base.mix, melody: { ...base.mix.melody, muted: true, solo: true } }
  });
  assert.equal(manualSolo.guideAutoMuted, false);
  assert.equal(manualSolo.mix.melody.muted, true);
  assert.equal(manualSolo.mix.melody.solo, false);
});

test("activateVoiceMix restores an audible vocal lane", () => {
  const base = normalizeSettings({
    presetId: "lofi",
    mode: "lyrics",
    lyrics: "one two three",
    voice: "female"
  });
  const muted = normalizeSettings({
    ...base,
    mix: {
      ...base.mix,
      vocals: { ...base.mix.vocals, volume: 0, muted: true, solo: true },
      melody: { ...base.mix.melody, solo: true },
      drums: { ...base.mix.drums, solo: true }
    }
  });
  const active = activateVoiceMix(muted);
  const defaults = defaultMix("lofi");
  assert.equal(active.mix.vocals.muted, false);
  assert.equal(active.mix.vocals.solo, false);
  assert.equal(active.mix.vocals.volume, defaults.vocals.volume);
  assert.equal(active.mix.melody.solo, false);
  assert.equal(active.mix.drums.solo, false);
});

test("activateVoiceMix preserves volume and leaves no-voice mixes alone", () => {
  const base = normalizeSettings({
    presetId: "lofi",
    mode: "lyrics",
    lyrics: "one two three",
    voice: "male",
    mix: { vocals: { volume: 0.33, muted: true, solo: false } }
  });
  const active = activateVoiceMix(base);
  assert.equal(active.mix.vocals.volume, 0.33);
  assert.equal(active.mix.vocals.muted, false);

  const none = normalizeSettings({
    ...base,
    voice: "none",
    mix: { ...base.mix, vocals: { volume: 0, muted: true, solo: false } }
  });
  const untouched = activateVoiceMix(none);
  assert.equal(untouched.mix.vocals.muted, true);
  assert.equal(untouched.mix.vocals.volume, 0);
});

test("applyTextBlend quietly follows lyrics and re-engages the voice", () => {
  const auto = normalizeSettings({
    presetId: "lofi",
    mode: "lyrics",
    lyrics: "one two three",
    voice: "none"
  });
  assert.equal(applyTextBlend(auto).voice, "blend");
  assert.equal(applyTextBlend({ ...auto, voice: "male" }).voice, "male");
  assert.equal(applyTextBlend({ ...auto, voice: "blend", lyrics: "" }).voice, "none");
  assert.equal(applyTextBlend({ ...auto, mode: "instrumental" }).voice, "none");

  const blend = applyTextBlend(auto);
  const guide = applyGuideAutoMute(blend);
  assert.equal(guide.guideAutoMuted, false, "text blend leaves the melody guide audible");
  assert.equal(guide.mix.melody.muted, false);
});

test("a voice=none share link no longer disables the automatic blend", () => {
  const link = normalizeSettings({
    presetId: "lofi",
    mode: "lyrics",
    lyrics: "one two three",
    voice: "none"
  });
  const decoded = decodeHash(`#${encodeHash(link)}`);
  assert.equal(decoded.voice, "none");
  assert.equal("voiceAuto" in decoded, false);
  const merged = normalizeSettings({ ...DEFAULT_SETTINGS, ...decoded });
  assert.equal(applyTextBlend(merged).voice, "blend");
});

test("smartChord defaults on, persists and round-trips through share links", () => {
  assert.equal(normalizeSettings().smartChord, true);
  assert.equal(normalizeSettings({ smartChord: false }).smartChord, false);
  assert.equal(arrangementOptions({ smartChord: false }).smartChord, false);

  const off = normalizeSettings({ prompt: "x", presetId: "chill", smartChord: false });
  assert.equal(encodeHash(off).includes("chords=0"), true);
  assert.equal(decodeHash(`#${encodeHash(off)}`).smartChord, false);

  const on = normalizeSettings({ prompt: "x", presetId: "chill" });
  assert.ok(!encodeHash(on).includes("chords="));
});

test("defaultMix includes every part", () => {
  const mix = defaultMix("ambient");
  assert.deepEqual(Object.keys(mix).sort(), [...PART_ORDER].sort());
  for (const part of PART_ORDER) {
    assert.ok(mix[part].volume >= 0 && mix[part].volume <= 1);
    assert.equal(mix[part].muted, false);
    assert.equal(mix[part].solo, false);
  }
});

test("normalizeMix keeps known lanes and clamps volume", () => {
  const mix = normalizeMix({ pad: { volume: 9 }, bass: { muted: true } }, "lofi");
  assert.equal(mix.pad.volume, 1);
  assert.equal(mix.bass.muted, true);
  assert.equal(mix.drums.volume, defaultMix("lofi").drums.volume);
});

test("deriveSeed prefers a custom seed, then the prompt", () => {
  assert.equal(deriveSeed({ prompt: "", seed: "" }), "softwave");
  assert.equal(deriveSeed({ prompt: "rainy", seed: "" }), "rainy");
  assert.equal(deriveSeed({ prompt: "rainy", seed: "  custom  " }), "custom");
});

test("arrangementOptions maps auto scale to null", () => {
  const options = arrangementOptions({
    prompt: "neon drive",
    presetId: "synthwave",
    key: 9,
    scale: "auto",
    tempo: 120,
    bars: 24,
    variation: 4
  });
  assert.equal(options.seed, "neon drive");
  assert.equal(options.presetId, "synthwave");
  assert.equal(options.key, 9);
  assert.equal(options.scale, null);
  assert.equal(options.bars, 24);
  assert.equal(options.variation, 4);
  assert.equal(options.voice, "none");
  assert.equal(options.voiceDiction, 0.75);

  const major = arrangementOptions({ prompt: "x", presetId: "chill", scale: "major" });
  assert.equal(major.scale, "major");

  const lyricOptions = arrangementOptions({ prompt: "x", mode: "lyrics", lyrics: "a b" });
  assert.equal(lyricOptions.mode, "lyrics");
  assert.equal(lyricOptions.lyrics, "a b");
});

test("encodeHash and decodeHash round-trip shareable fields", () => {
  const settings = normalizeSettings({
    prompt: "rainy study",
    seed: "custom",
    presetId: "chill",
    key: 3,
    scale: "major",
    tempo: 100,
    bars: 16,
    variation: 2
  });
  const hash = encodeHash(settings);
  const decoded = decodeHash(`#${hash}`);
  assert.equal(decoded.prompt, "rainy study");
  assert.equal(decoded.seed, "custom");
  assert.equal(decoded.presetId, "chill");
  assert.equal(decoded.key, "3");
  assert.equal(decoded.scale, "major");
  assert.equal(decoded.tempo, "100");
  assert.equal(decoded.bars, "16");
  assert.equal(decoded.variation, "2");
});

test("lyrics mode and voice settings round-trip through the share link", () => {
  const settings = normalizeSettings({
    prompt: "neon night",
    mode: "lyrics",
    lyrics: "one two three\nfour five",
    presetId: "synthwave",
    bars: 16,
    voice: "choir",
    voiceVibrato: 0.6,
    voiceBreath: 0.2,
    voiceDiction: 0.8,
    choirSize: 5
  });
  const decoded = decodeHash(`#${encodeHash(settings)}`);
  assert.equal(decoded.mode, "lyrics");
  assert.equal(decoded.lyrics, "one two three\nfour five");
  assert.equal(decoded.voice, "choir");
  assert.equal(decoded.voiceVibrato, "0.60");
  assert.equal(decoded.voiceBreath, "0.20");
  assert.equal(decoded.voiceDiction, "0.80");
  assert.equal(decoded.choirSize, "5");

  const instrumental = normalizeSettings({ prompt: "rain", mode: "instrumental" });
  const plain = decodeHash(`#${encodeHash(instrumental)}`);
  assert.equal(plain.mode, "instrumental");
  assert.equal(plain.lyrics, undefined);
});

test("empty prompt and seed survive a share link", () => {
  const settings = normalizeSettings({ prompt: "", seed: "", presetId: "cinematic" });
  const decoded = decodeHash(`#${encodeHash(settings)}`);
  assert.equal(decoded.prompt, "");
  assert.equal(decoded.seed, "");
});

test("decodeHash ignores empty and unknown fragments", () => {
  assert.equal(decodeHash(""), null);
  assert.equal(decodeHash("#"), null);
  assert.equal(decodeHash("#unknown=1"), null);
  assert.equal(decodeHash("#studio"), null);
  assert.deepEqual(decodeHash("#preset=chill"), { presetId: "chill" });
});

test("loadSettings and saveSettings use storage safely", () => {
  const store = memoryStore();
  const settings = normalizeSettings({ prompt: "saved", presetId: "uplifting", tempo: 130 });
  assert.equal(saveSettings(settings, store), true);
  assert.ok(store.getItem(STORAGE_KEY).includes("uplifting"));
  assert.deepEqual(loadSettings(store), normalizeSettings(settings));

  store.setItem(STORAGE_KEY, "{not json");
  assert.deepEqual(loadSettings(store), normalizeSettings());

  assert.equal(saveSettings(settings, null), false);
  assert.deepEqual(loadSettings(null), normalizeSettings());
});

test("normalizeMelodyEdits clamps, spaces and trims melody edits", () => {
  assert.deepEqual(normalizeMelodyEdits(null), []);
  assert.deepEqual(normalizeMelodyEdits([0, 1, -2]), [0, 1, -2]);
  assert.deepEqual(normalizeMelodyEdits([99, -99]), [12, -12]);
  assert.deepEqual(normalizeMelodyEdits([0, 3, 0, 0]), [0, 3]);
  assert.deepEqual(normalizeMelodyEdits({ 0: 1, 2: "x", 4: "-3" }), [1, 0, 0, 0, -3]);
  assert.deepEqual(normalizeMelodyEdits([1, 2, 3], 2), [1, 2]);
});

test("melody edit share params round-trip and ignore junk", () => {
  const edits = [0, 2, 0, -3, 1];
  const encoded = melodyEditsParam(edits);
  assert.equal(encoded, "1.2~3.-3~4.1");
  assert.deepEqual(parseMelodyEdits(encoded), normalizeMelodyEdits(edits));
  assert.deepEqual(parseMelodyEdits(""), []);
  assert.deepEqual(parseMelodyEdits("junk~1.2~-1.3~999.1"), [0, 2]);

  const settings = normalizeSettings({
    prompt: "neon night",
    mode: "lyrics",
    lyrics: "one two three",
    melodyEdits: edits
  });
  assert.deepEqual(normalizeSettings(settings).melodyEdits, normalizeMelodyEdits(edits));
  const decoded = decodeHash(`#${encodeHash(settings)}`);
  assert.deepEqual(decoded.melodyEdits, normalizeMelodyEdits(edits));
});

test("melody locks round-trip through settings and share links", () => {
  const base = normalizeSettings({
    prompt: "neon night",
    mode: "lyrics",
    lyrics: "Automatic Lien as a Remedy",
    presetId: "lofi",
    key: 4,
    scale: "dorian",
    bars: 16
  });
  const lock = melodyLockFromNotes(
    [
      { beat: 0, dur: 1, midi: 60, lineIndex: 0 },
      { beat: 1, dur: 1, midi: 64, lineIndex: 1 }
    ],
    { barsPerLine: 2, capacity: 4, context: melodyLockContext(base) }
  );
  assert.ok(lock);
  const settings = normalizeSettings({ ...base, melodyLock: lock, melodyEdits: [0, 2] });
  assert.deepEqual(settings.melodyLock.notes, lock.notes);
  const encoded = encodeHash(settings);
  assert.match(encoded, /(?:^|&)fit=/);
  const decoded = decodeHash(`#${encoded}`);
  assert.ok(decoded.melodyLock);
  const round = normalizeSettings({ ...settings, ...decoded });
  assert.deepEqual(round.melodyLock.notes, lock.notes);
  assert.equal(round.melodyLock.context.key, 4);
  assert.equal(round.melodyLock.context.scale, "dorian");
  assert.deepEqual(round.melodyEdits, [0, 2]);
});

test("isAudibleMix flags silent mixes and ensureAudibleMix repairs them", () => {
  assert.equal(isAudibleMix(normalizeSettings({})), true);

  assert.equal(isAudibleMix(normalizeSettings({ master: 0 })), false);
  const repairedMaster = ensureAudibleMix(normalizeSettings({ master: 0 }));
  assert.equal(repairedMaster.master, DEFAULT_SETTINGS.master);
  assert.equal(isAudibleMix(repairedMaster), true);

  const allMuted = {};
  for (const part of PART_ORDER) allMuted[part] = { volume: 0.5, muted: true, solo: false };
  const mutedMix = normalizeSettings({ mix: allMuted });
  assert.equal(isAudibleMix(mutedMix), false);
  assert.equal(isAudibleMix(ensureAudibleMix(mutedMix)), true);

  const allZero = {};
  for (const part of PART_ORDER) allZero[part] = { volume: 0, muted: false, solo: false };
  const zeroMix = normalizeSettings({ mix: allZero });
  assert.equal(isAudibleMix(zeroMix), false);
  assert.equal(isAudibleMix(ensureAudibleMix(zeroMix)), true);
});

test("ensureAudibleMix leaves an audible mix unchanged", () => {
  const base = normalizeSettings({});
  const result = ensureAudibleMix(base);
  assert.equal(result.master, base.master);
  assert.deepEqual(result.mix, base.mix);
});

test("isAudibleMix respects solo lanes", () => {
  const soloed = {};
  for (const part of PART_ORDER) soloed[part] = { volume: 0.6, muted: false, solo: false };
  soloed[PART_ORDER[0]] = { volume: 0.6, muted: false, solo: true };
  soloed[PART_ORDER[1]] = { volume: 0, muted: true, solo: false };
  const settings = normalizeSettings({ mix: soloed });
  assert.equal(isAudibleMix(settings), true);

  const silentSolo = { ...soloed };
  silentSolo[PART_ORDER[0]] = { volume: 0, muted: true, solo: true };
  assert.equal(isAudibleMix(normalizeSettings({ mix: silentSolo })), false);
});

test("isSingingWords requires a lead voice, not the quiet text blend", () => {
  assert.equal(isSingingWords(normalizeSettings({})), false);

  const lyricsNone = normalizeSettings({ mode: "lyrics", voice: "none", lyrics: "hello world" });
  assert.equal(isSingingWords(lyricsNone), false);

  const instrumentalBlend = normalizeSettings({ mode: "instrumental", voice: "blend", lyrics: "hello world" });
  assert.equal(isSingingWords(instrumentalBlend), false);

  const blend = normalizeSettings({ mode: "lyrics", voice: "blend", lyrics: "hello world" });
  assert.equal(isSingingWords(blend), false, "the automatic text blend is not a lead singer");

  for (const voice of ["female", "male", "choir"]) {
    const lead = normalizeSettings({ mode: "lyrics", voice, lyrics: "hello world" });
    assert.equal(isSingingWords(lead), true, `${voice} sings`);
    assert.equal(isLeadVoice(voice), true);
  }
  assert.equal(isLeadVoice("blend"), false);
  assert.equal(isLeadVoice("none"), false);

  const noWords = normalizeSettings({ mode: "lyrics", voice: "female", lyrics: "   " });
  assert.equal(isSingingWords(noWords), false);
});
