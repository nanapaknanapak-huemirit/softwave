import test from "node:test";
import assert from "node:assert/strict";

import {
  buildArrangement,
  planMedleySections
} from "../assets/js/composer.js";
import { Kit } from "../assets/js/instruments.js";
import { PRESETS, PRESET_ORDER } from "../assets/js/presets.js";
import {
  MAX_MEDLEY_GENRES,
  decodeHash,
  defaultMix,
  encodeHash,
  normalizeMedley,
  normalizeSettings,
  requiredMedleyBars
} from "../assets/js/state.js";
import { chordPitchClasses } from "../assets/js/theory.js";

const MEDLEY = ["lofi", "cinematic", "ambient", "synthwave", "epiclayers"];

test("planMedleySections gives every genre an 8-bar section", () => {
  const sections = planMedleySections(16, MEDLEY);
  assert.equal(sections.reduce((sum, section) => sum + section.bars, 0), 48);
  assert.equal(sections[0].name, "Intro");
  assert.equal(sections[0].bars, 4);
  assert.equal(sections.at(-1).name, "Outro");
  assert.equal(sections.at(-1).bars, 4);
  for (const section of sections.slice(1, -1)) {
    assert.equal(section.bars, 8);
  }
  const used = new Set(sections.map((section) => section.genreId));
  for (const id of MEDLEY) assert.ok(used.has(id), `${id} should appear`);
  assert.equal(sections[0].genreId, MEDLEY[0]);
  assert.equal(sections.at(-1).genreId, MEDLEY[0]);
});

test("five-genre medley auto-extends and stays deterministic", () => {
  const options = { seed: "medley", presetId: "lofi", medley: MEDLEY, bars: 16, key: 4, tempo: 90 };
  const a = buildArrangement(options);
  const b = buildArrangement(options);
  assert.equal(a.bars, 48);
  assert.equal(a.medley.length, 5);
  assert.equal(a.sections.length, 7);
  assert.equal(a.presetId, "lofi");
  assert.deepEqual(a.parts, b.parts);
  assert.deepEqual(a.sections, b.sections);

  for (const id of MEDLEY) {
    assert.ok(a.sectionGenres.includes(id), `${id} should own a section`);
    assert.ok(a.presets[id], `${id} should have a preset`);
  }
  for (const note of Object.values(a.parts).flat()) {
    if (note.genreId) assert.ok(MEDLEY.includes(note.genreId));
  }

  const other = buildArrangement({ ...options, variation: 1 });
  assert.notDeepEqual(a.parts, other.parts);
});

test("medley keeps one key, scale, tempo and melody register", () => {
  const arrangement = buildArrangement({
    seed: "medley-key",
    presetId: "lofi",
    medley: MEDLEY,
    bars: 32,
    key: 4,
    tempo: 90
  });
  assert.equal(arrangement.keyName, "E");
  assert.equal(arrangement.scale, PRESETS.lofi.scale);
  assert.equal(arrangement.tempo, 90);

  for (const note of arrangement.parts.melody) {
    assert.ok(note.midi >= 60 && note.midi <= 91, "melody stays in one register");
  }
  const last = arrangement.parts.melody.at(-1);
  assert.equal(last.midi % 12, arrangement.key, "final melody note resolves to the tonic");
});

test("strong melody beats land on the shared anchor progression", () => {
  const arrangement = buildArrangement({
    seed: "medley-chords",
    presetId: "lofi",
    medley: MEDLEY,
    bars: 48,
    key: 4,
    tempo: 90
  });
  const progression = PRESETS[arrangement.presetId].progression;
  const melody = arrangement.parts.melody;
  for (let index = 0; index < melody.length - 1; index += 1) {
    const note = melody[index];
    if (note.beat % 2 !== 0) continue;
    const bar = Math.floor(note.beat / 4);
    const degree = progression[bar % progression.length];
    const classes = chordPitchClasses(arrangement.key, arrangement.scale, degree, 4);
    assert.ok(
      classes.has(((note.midi % 12) + 12) % 12),
      `note at beat ${note.beat} should be a chord tone`
    );
  }
});

test("lyrics medley keeps the shared progression and mirrors vocals", () => {
  const lyrics = "one two three\nfour five six\nseven eight\nnine ten";
  const arrangement = buildArrangement({
    seed: "medley-lyrics",
    presetId: "lofi",
    medley: MEDLEY,
    bars: 48,
    key: 4,
    tempo: 90,
    mode: "lyrics",
    lyrics,
    voice: "choir"
  });
  assert.equal(arrangement.mode, "lyrics");
  assert.equal(arrangement.medley.length, 5);
  assert.ok(arrangement.parts.melody.length > 0);
  assert.equal(arrangement.parts.vocals.length, arrangement.parts.melody.length);
  assert.equal(arrangement.parts.harmony.length, arrangement.parts.vocals.length);
  for (const note of arrangement.parts.melody) {
    assert.ok(note.genreId, "lyrics notes carry a genre id");
    assert.ok(note.vowel);
  }
});

test("fifteen genres reach the 128-bar cap", () => {
  const medley = PRESET_ORDER.slice(0, MAX_MEDLEY_GENRES);
  const sections = planMedleySections(32, medley);
  assert.equal(sections.reduce((sum, section) => sum + section.bars, 0), 128);
  const arrangement = buildArrangement({ seed: "max", presetId: medley[0], medley, bars: 32 });
  assert.equal(arrangement.bars, 128);
  assert.equal(new Set(arrangement.sectionGenres).size, MAX_MEDLEY_GENRES);
});

test("single-preset arrangements keep their old shape", () => {
  const arrangement = buildArrangement({ seed: "solo", presetId: "chill", bars: 16 });
  assert.deepEqual(arrangement.medley, []);
  assert.deepEqual(arrangement.sectionGenres, arrangement.sections.map(() => "chill"));
  assert.deepEqual(Object.keys(arrangement.presets), ["chill"]);
  for (const note of Object.values(arrangement.parts).flat()) {
    if (note.genreId) assert.equal(note.genreId, "chill");
  }
});

test("Kit resolves pad, bass, arp and lead parameters per genre", () => {
  const ctx = {
    sampleRate: 64,
    createBuffer: () => ({ getChannelData: () => new Float32Array(128) })
  };
  const arrangement = buildArrangement({
    seed: "kit",
    presetId: "lofi",
    medley: MEDLEY,
    bars: 16
  });
  const kit = new Kit(ctx, arrangement.preset, 0.5, {}, arrangement.presets);
  assert.equal(kit.presetFor({ genreId: "cinematic" }).id, "cinematic");
  assert.equal(kit.presetFor({ genreId: "ambient" }).pad.octave, PRESETS.ambient.pad.octave);
  assert.equal(kit.presetFor({}).id, "lofi");
  assert.equal(kit.presetFor({ genreId: "missing" }).id, "lofi");
});

test("medley state normalizes, dedupes, caps and anchors", () => {
  assert.deepEqual(normalizeMedley("lofi, cinematic,lofi, nope"), ["lofi", "cinematic"]);
  assert.deepEqual(normalizeMedley(MEDLEY), MEDLEY);
  const many = PRESET_ORDER.concat(PRESET_ORDER);
  assert.equal(normalizeMedley(many).length, MAX_MEDLEY_GENRES);

  const settings = normalizeSettings({ presetId: "chill", medley: ["ambient", "lofi"], bars: 8 });
  assert.equal(settings.presetId, "ambient");
  assert.deepEqual(settings.medley, ["ambient", "lofi"]);
  assert.equal(settings.bars, requiredMedleyBars(2));
  assert.equal(settings.bars, 24);
  assert.equal(requiredMedleyBars(5), 48);
  assert.equal(requiredMedleyBars(15), 128);
  assert.equal(requiredMedleyBars(1), 0);
});

test("medley default mix averages the selected genre levels", () => {
  const mix = defaultMix("lofi", ["lofi", "ambient"]);
  const expected = (PRESETS.lofi.levels.pad + PRESETS.ambient.levels.pad) / 2;
  assert.ok(Math.abs(mix.pad.volume - expected) < 1e-9);
  assert.deepEqual(Object.keys(mix).sort(), ["arp", "bass", "chords", "drums", "harmony", "melody", "pad", "vocals"]);
});

test("medley share links round-trip and legacy links stay single", () => {
  const settings = normalizeSettings({ presetId: "lofi", medley: MEDLEY, bars: 32 });
  const decoded = decodeHash(`#${encodeHash(settings)}`);
  assert.equal(decoded.presetId, "lofi");
  assert.equal(decoded.medley, MEDLEY.join(","));
  assert.equal(decoded.bars, "48");

  const legacy = normalizeSettings({ presetId: "chill", bars: 16 });
  const legacyHash = encodeHash(legacy);
  assert.ok(!legacyHash.includes("medley="));
  assert.equal(decodeHash(`#${legacyHash}`).medley, undefined);

  const single = normalizeSettings({ medley: ["lofi"], bars: 16 });
  assert.ok(!encodeHash(single).includes("medley="));
});
