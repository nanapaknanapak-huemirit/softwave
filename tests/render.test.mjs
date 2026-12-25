import test from "node:test";
import assert from "node:assert/strict";

import {
  MASTER_CEILING,
  applyMasterFades,
  finalizeBuffer,
  peakNormalize,
  sanitizeBuffer
} from "../assets/js/render.js";

function mockBuffer(channels, sampleRate = 100) {
  return {
    numberOfChannels: channels.length,
    length: channels[0]?.length || 0,
    sampleRate,
    getChannelData(channel) {
      return channels[channel];
    }
  };
}

function peakOf(buffer) {
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    for (const value of buffer.getChannelData(channel)) {
      if (Number.isFinite(value)) peak = Math.max(peak, Math.abs(value));
    }
  }
  return peak;
}

test("MASTER_CEILING sits at -1 dBFS", () => {
  assert.ok(Math.abs(MASTER_CEILING - Math.pow(10, -1 / 20)) < 0.001);
});

test("applyMasterFades shapes both ends with raised-cosine envelopes", () => {
  const left = new Float32Array(101).fill(1);
  const right = new Float32Array(101).fill(-1);
  const buffer = mockBuffer([left, right], 100);
  applyMasterFades(buffer, { sampleRate: 100, fadeIn: 0.1, fadeOut: 0.2 });
  assert.equal(left[0], 0);
  assert.equal(right[0], 0);
  assert.equal(left[100], 0);
  assert.equal(right[100], 0);
  const secondFrame = 0.5 - 0.5 * Math.cos(Math.PI / 9);
  assert.ok(Math.abs(left[1] - secondFrame) < 1e-6);
  assert.ok(Math.abs(right[1] + secondFrame) < 1e-6);
  for (let i = 1; i < 10; i += 1) {
    assert.ok(left[i] > left[i - 1], "fade-in rises smoothly");
  }
  assert.equal(left[10], 1);
  assert.equal(left[50], 1);
  assert.equal(left[80], 1);
  assert.equal(left[81], 1);
  for (let i = 82; i <= 100; i += 1) {
    assert.ok(left[i] < left[i - 1], "fade-out falls smoothly");
  }
  for (let i = 0; i < left.length; i += 1) {
    assert.ok(Math.abs(left[i] + right[i]) < 1e-9);
  }

  const short = mockBuffer([new Float32Array([1, 1, 1])], 100);
  applyMasterFades(short, { sampleRate: 100, fadeIn: 1, fadeOut: 1 });
  assert.ok(Math.abs(short.getChannelData(0)[0]) < 1e-9);
  assert.ok(Math.abs(short.getChannelData(0)[1] - 0.25) < 1e-6);
  assert.ok(Math.abs(short.getChannelData(0)[2]) < 1e-9);
  const untouched = mockBuffer([new Float32Array([0.5, 0.5])], 100);
  applyMasterFades(untouched, { sampleRate: 100, fadeIn: 0, fadeOut: 0 });
  assert.deepEqual([...untouched.getChannelData(0)], [0.5, 0.5]);
});

test("peakNormalize boosts quiet buffers and attenuates loud ones", () => {
  const quiet = mockBuffer([Float32Array.from([0.1, -0.2]), Float32Array.from([0.05, 0.2])]);
  const boost = peakNormalize(quiet, 0.891);
  assert.ok(boost > 1);
  assert.ok(Math.abs(peakOf(quiet) - 0.891) < 1e-6);

  const loud = mockBuffer([Float32Array.from([1.5, -2]), Float32Array.from([0.5, 1.8])]);
  const cut = peakNormalize(loud, 0.891);
  assert.ok(cut < 1);
  assert.ok(Math.abs(peakOf(loud) - 0.891) < 1e-6);

  const noBoost = mockBuffer([Float32Array.from([0.1, -0.2])]);
  const untouched = peakNormalize(noBoost, 0.891, { allowBoost: false });
  assert.equal(untouched, 1);
  assert.ok(Math.abs(peakOf(noBoost) - 0.2) < 1e-6);

  const noCutWithNoBoost = mockBuffer([Float32Array.from([1.5, -2])]);
  peakNormalize(noCutWithNoBoost, 0.891, { allowBoost: false });
  assert.ok(Math.abs(peakOf(noCutWithNoBoost) - 0.891) < 1e-6);

  const silent = mockBuffer([Float32Array.from([0.00001, -0.00002])]);
  peakNormalize(silent, 0.891, { silenceFloor: 1e-4 });
  assert.ok(Math.abs(peakOf(silent) - 0.00002) < 1e-9);

  const already = mockBuffer([Float32Array.from([0.891, -0.891])]);
  assert.equal(peakNormalize(already, 0.891), 1);
});

test("sanitizeBuffer clears non-finite samples", () => {
  const buffer = mockBuffer([
    Float32Array.from([0.25, Number.NaN, Number.POSITIVE_INFINITY]),
    Float32Array.from([Number.NEGATIVE_INFINITY, -0.5, Number.NaN])
  ]);
  sanitizeBuffer(buffer);
  assert.deepEqual([...buffer.getChannelData(0)], [0.25, 0, 0]);
  assert.deepEqual([...buffer.getChannelData(1)], [0, -0.5, 0]);
});

test("finalizeBuffer sanitizes, fades and normalizes in order", () => {
  const left = Float32Array.from([Number.NaN, 1, -1, Number.POSITIVE_INFINITY, 1, -1, 1, Number.NaN]);
  const right = new Float32Array(left);
  const buffer = mockBuffer([left, right], 10);
  finalizeBuffer(buffer, { sampleRate: 10, fadeIn: 0.2, fadeOut: 0.2, target: 0.5 });
  for (const value of left) assert.ok(Number.isFinite(value));
  assert.equal(left[0], 0);
  assert.equal(left[7], 0);
  assert.ok(Math.abs(peakOf(buffer) - 0.5) < 1e-6);
  assert.deepEqual([...left], [...right]);

  const raw = mockBuffer([Float32Array.from([0.1, 0.2, 0.1])], 10);
  finalizeBuffer(raw, { sampleRate: 10, normalize: false });
  assert.ok(Math.abs(peakOf(raw) - 0.2) < 1e-6);

  const defaultTarget = mockBuffer([Float32Array.from([0.1, -0.2])], 10);
  finalizeBuffer(defaultTarget, { sampleRate: 10 });
  assert.ok(Math.abs(peakOf(defaultTarget) - MASTER_CEILING) < 1e-6);
});
