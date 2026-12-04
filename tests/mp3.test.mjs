import test from "node:test";
import assert from "node:assert/strict";

import { encodeMp3, floatToInt16, mp3Blob } from "../assets/js/mp3.js";

function fakeBuffer(channels, length, sampleRate = 44100) {
  const data = channels.map((_, channel) =>
    Float32Array.from({ length }, (_, i) => Math.sin((i / sampleRate) * 440 * 2 * Math.PI) * (0.4 + channel * 0.1))
  );
  return {
    numberOfChannels: channels.length,
    length,
    sampleRate,
    getChannelData(channel) {
      return data[channel];
    }
  };
}

test("floatToInt16 clamps and scales samples", () => {
  const output = floatToInt16(Float32Array.from([0, 1, -1, 2, -2, 0.5, -0.5]));
  assert.deepEqual(Array.from(output), [0, 0x7fff, -0x8000, 0x7fff, -0x8000, Math.floor(0.5 * 0x7fff), -0x4000]);
});

test("encodeMp3 writes a valid MP3 frame with the vendored encoder", async () => {
  const bytes = await encodeMp3(fakeBuffer([2, 2], 44100));
  assert.ok(bytes instanceof Uint8Array);
  assert.ok(bytes.length > 1000);
  assert.equal(bytes[0], 0xff);
  assert.equal(bytes[1] & 0xe0, 0xe0);
});

test("encodeMp3 assembles mono frames, reports progress and flushes", async () => {
  const calls = [];
  const progress = [];
  const encoder = {
    encodeBuffer(left, right) {
      calls.push({ length: left.length, right });
      return Int8Array.from([0xaa, 0xbb]);
    },
    flush() {
      return Int8Array.from([0xcc]);
    }
  };

  const bytes = await encodeMp3(fakeBuffer([1], 2500), {
    createEncoder: () => encoder,
    onProgress: (percent) => progress.push(percent)
  });

  assert.equal(calls.length, 3);
  assert.equal(calls[0].length, 1152);
  assert.equal(calls[1].length, 1152);
  assert.equal(calls[2].length, 196);
  assert.ok(calls.every((call) => call.right === undefined));
  assert.deepEqual(Array.from(bytes), [0xaa, 0xbb, 0xaa, 0xbb, 0xaa, 0xbb, 0xcc]);
  assert.equal(progress.at(-1), 100);
});

test("encodeMp3 passes both channels to a stereo encoder", async () => {
  let received = null;
  const encoder = {
    encodeBuffer(left, right) {
      received = { left: left.length, right: right?.length };
      return Int8Array.from([0x01]);
    },
    flush() {
      return new Int8Array(0);
    }
  };

  await encodeMp3(fakeBuffer([2, 2], 1152), { createEncoder: () => encoder });
  assert.deepEqual(received, { left: 1152, right: 1152 });
});

test("mp3Blob exposes the audio/mpeg MIME type", () => {
  assert.equal(mp3Blob(Uint8Array.from([0xff, 0xfb])).type, "audio/mpeg");
});
