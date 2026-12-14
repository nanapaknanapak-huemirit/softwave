import test from "node:test";
import assert from "node:assert/strict";

import { partPan, partDelaySend, partReverbSend, softClipCurve } from "../assets/js/effects.js";
import { PRESETS } from "../assets/js/presets.js";
import { PART_ORDER } from "../assets/js/composer.js";

test("partPan spreads the stereo field across the mix", () => {
  assert.ok(partPan("pad", {}) < 0);
  assert.ok(partPan("chords", {}) > 0);
  assert.ok(partPan("arp", {}) > 0);
  assert.equal(partPan("bass", {}), 0);
  assert.equal(partPan("drums", {}), 0);
});

test("partPan honours a preset width multiplier", () => {
  const normal = partPan("arp", {});
  const wide = partPan("arp", { width: 1.7 });
  assert.ok(Math.abs(wide) > Math.abs(normal));
  assert.ok(Math.abs(wide - normal) > 0.1);
});

test("partPan clamps extreme widths and override pans", () => {
  assert.equal(partPan("arp", { pan: { arp: 0.9 }, width: 4 }), 1);
  assert.equal(partPan("arp", { pan: { arp: -0.9 }, width: 4 }), -1);
  assert.equal(partPan("bass", { width: 8 }), 0);
});

test("every preset keeps every part inside the stereo field", () => {
  for (const preset of Object.values(PRESETS)) {
    for (const part of PART_ORDER) {
      const pan = partPan(part, preset);
      assert.ok(pan >= -1 && pan <= 1, `${preset.id}/${part} pan ${pan} is out of range`);
    }
  }
});

test("the wide stereo preset is noticeably wider than the default", () => {
  const normal = Math.abs(partPan("arp", {}));
  const wide = Math.abs(partPan("arp", PRESETS.widestereo));
  assert.ok(wide > normal + 0.2);
});

test("vocals and harmony stay drier so consonants read clearly", () => {
  for (const name of ["vocals", "harmony"]) {
    assert.ok(partReverbSend(name) <= 0.3, `${name} reverb send stays low`);
    assert.ok(partDelaySend(name) < 0.15, `${name} delay send stays low`);
  }
  assert.equal(partReverbSend("drums"), 0);
  assert.equal(partDelaySend("bass"), 0);
  assert.ok(partReverbSend("pad") > partReverbSend("vocals"));
});

test("unknown parts fall back to sensibly dry sends", () => {
  assert.equal(typeof partReverbSend("mystery"), "number");
  assert.equal(typeof partDelaySend("mystery"), "number");
  assert.ok(partReverbSend("mystery") <= 0.5);
  assert.ok(partDelaySend("mystery") <= 0.45);
});

test("soft clip curve is bounded, centred and monotonic", () => {
  const curve = softClipCurve(1.12, 257);
  assert.equal(curve.length, 257);
  assert.ok(Math.abs(curve[0] + 1) < 1e-6);
  assert.ok(Math.abs(curve[256] - 1) < 1e-6);
  assert.ok(Math.abs(curve[128]) < 1e-6);
  for (let index = 1; index < curve.length; index += 1) {
    assert.ok(curve[index] >= curve[index - 1], "curve rises from -1 to 1");
    assert.ok(curve[index] <= 1 && curve[index] >= -1);
  }
});
