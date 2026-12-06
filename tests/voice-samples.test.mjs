import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

const root = new URL("../", import.meta.url);

function readText(path) {
  return readFileSync(new URL(path, root), "utf8");
}

function readJson(path) {
  return JSON.parse(readText(path));
}

test("voice manifest describes local reference clips and derived approximations", () => {
  const manifest = readJson("assets/audio/voices/manifest.json");
  assert.equal(manifest.version, 1);
  assert.match(manifest.engine, /^edge-tts /);
  assert.equal(Object.keys(manifest.voices).length, 2);
  for (const [id, voice] of Object.entries(manifest.voices)) {
    assert.equal(voice.file, `${id}-ref.mp3`);
    assert.ok(voice.label.length > 0);
    assert.match(voice.source, /Microsoft Edge TTS/);
    assert.ok(voice.gain > 0 && voice.gain <= 1);
  }
  assert.equal(manifest.derived.choir.from, "female");
  assert.equal(manifest.derived.blend.from, "female");
  assert.match(manifest.note, /never used in the composition/i);
});

test("reference MP3 files are present and non-trivial", () => {
  const manifest = readJson("assets/audio/voices/manifest.json");
  for (const voice of Object.values(manifest.voices)) {
    const file = new URL(`assets/audio/voices/${voice.file}`, root);
    assert.ok(statSync(file).size > 4000, `${voice.file} should contain audio`);
    const header = readFileSync(file).subarray(0, 3).toString("latin1");
    assert.ok(header === "ID3" || header.charCodeAt(0) === 0xff);
  }
});

test("preview and server reference the local sample bank", () => {
  const preview = readText("assets/js/preview.js");
  assert.match(preview, /female-ref\.mp3/);
  assert.match(preview, /male-ref\.mp3/);
  assert.match(preview, /new Audio\(src\)/);
  assert.doesNotMatch(preview, /\bfetch\s*\(/);

  const serve = readText("scripts/serve.mjs");
  assert.match(serve, /\.mp3["']?\s*:\s*["']audio\/mpeg["']/);
});
