import test from "node:test";
import assert from "node:assert/strict";

import { blendPresets, detectGenres, getPreset, resolveGenreName } from "../assets/js/presets.js";
import { Rng } from "../assets/js/seed.js";
import { buildArrangement } from "../assets/js/composer.js";
import {
  arrangementOptions,
  decodeHash,
  encodeHash,
  normalizeBlend,
  normalizeSettings
} from "../assets/js/state.js";

test("detectGenres ranks and weights multiple matches", () => {
  const genres = detectGenres("dusty lo-fi drums with dreamy synthwave pads");
  assert.ok(genres.length >= 2);
  const ids = genres.map((entry) => entry.id);
  assert.ok(ids.includes("lofi"));
  assert.ok(ids.includes("dreamy") || ids.includes("synthwave"));
  const total = genres.reduce((sum, entry) => sum + entry.weight, 0);
  assert.ok(Math.abs(total - 1) < 0.01);
  assert.deepEqual(detectGenres(""), []);
});

test("resolveGenreName understands ids, names and keywords", () => {
  assert.equal(resolveGenreName("synthwave"), "synthwave");
  assert.equal(resolveGenreName("Lo-fi"), "lofi");
  assert.equal(resolveGenreName("80s retro"), "synthwave");
  assert.equal(resolveGenreName("not a genre"), null);
});

test("blendPresets averages continuous fields and keeps discrete ones from the top", () => {
  const entries = [
    { id: "lofi", weight: 0.75 },
    { id: "synthwave", weight: 0.25 }
  ];
  const blended = blendPresets(entries, new Rng("blend"));
  const lofi = getPreset("lofi");
  const synthwave = getPreset("synthwave");
  assert.match(blended.id, /^blend:/);
  assert.equal(blended.scale, lofi.scale);
  assert.deepEqual(blended.progression, lofi.progression);
  assert.equal(blended.chordSize, lofi.chordSize);
  assert.equal(blended.pad.wave, lofi.pad.wave);
  const expectedTempo = Math.round(lofi.tempo * 0.75 + synthwave.tempo * 0.25);
  assert.equal(blended.tempo, expectedTempo);
  assert.ok(blended.pad.cutoff > Math.min(lofi.pad.cutoff, synthwave.pad.cutoff));
  assert.ok(blended.pad.cutoff < Math.max(lofi.pad.cutoff, synthwave.pad.cutoff));
});

test("blend output is deterministic for the same seed", () => {
  const entries = [
    { id: "lofi", weight: 0.5 },
    { id: "synthwave", weight: 0.3 },
    { id: "dreamy", weight: 0.2 }
  ];
  const a = blendPresets(entries, new Rng("same"));
  const b = blendPresets(entries, new Rng("same"));
  const c = blendPresets(entries, new Rng("other"));
  assert.deepEqual(a, b);
  assert.deepEqual(a.drums, b.drums);
  assert.notDeepEqual(a.drums, c.drums);
});

test("a blended arrangement uses the hybrid preset and stable id", () => {
  const options = {
    seed: "blend-arrangement",
    presetId: "lofi",
    blend: [
      { id: "lofi", weight: 3 },
      { id: "synthwave", weight: 2 },
      { id: "dreamy", weight: 1 }
    ],
    bars: 8
  };
  const a = buildArrangement(options);
  const b = buildArrangement(options);
  assert.match(a.presetId, /^blend:lofi:0\.50\+synthwave:0\.33\+dreamy:0\.17$/);
  assert.deepEqual(a.preset.drums, b.preset.drums);
  assert.deepEqual(a.blend, [
    { id: "lofi", weight: 0.5 },
    { id: "synthwave", weight: 0.333 },
    { id: "dreamy", weight: 0.167 }
  ]);
  assert.equal(a.sections[0].genreId, a.preset.id);
});

test("normalizeBlend dedupes, caps and normalizes weights", () => {
  const blend = normalizeBlend([
    { id: "lofi", weight: 2 },
    { id: "lofi", weight: 1 },
    { id: "synthwave", weight: 1 },
    { id: "not-real", weight: 9 }
  ]);
  assert.deepEqual(blend, [
    { id: "lofi", weight: 0.75 },
    { id: "synthwave", weight: 0.25 }
  ]);
  assert.deepEqual(normalizeBlend("lofi~0.4,synthwave~0.6"), [
    { id: "lofi", weight: 0.4 },
    { id: "synthwave", weight: 0.6 }
  ]);
});

test("prompt-derived blend persists and round-trips through share links", () => {
  const settings = normalizeSettings({ prompt: "dusty lo-fi with dreamy synthwave", bars: 16 });
  assert.ok(settings.blend.length >= 2);
  const encoded = encodeHash(settings);
  assert.match(encoded, /blend=/);
  const decoded = decodeHash(`#${encoded}`);
  const roundTrip = normalizeSettings(decoded);
  assert.deepEqual(roundTrip.blend, settings.blend);
  const options = arrangementOptions(roundTrip);
  assert.ok(options.blend.length >= 2);

  const cleared = normalizeSettings({ prompt: "dusty lo-fi with dreamy synthwave", blend: [] });
  assert.deepEqual(cleared.blend, []);
  const clearedHash = encodeHash(cleared);
  assert.ok(!clearedHash.includes("blend="));
  assert.equal(normalizeSettings(decodeHash(`#${clearedHash}`)).blend.length, 0);
});

test("a single quick-vibe pick wins over prompt detection in share links", () => {
  const settings = normalizeSettings({
    prompt: "dusty lo-fi with dreamy synthwave pads",
    presetId: "pop",
    blend: [{ id: "pop", weight: 1 }]
  });
  const encoded = encodeHash(settings);
  assert.match(encoded, /blend=pop(?:%7E|~)1/);
  const decoded = normalizeSettings(decodeHash(`#${encoded}`));
  assert.deepEqual(decoded.blend, [{ id: "pop", weight: 1 }]);
  assert.equal(buildArrangement(arrangementOptions(decoded)).presetId, "pop");
});
