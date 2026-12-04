const FRAME_SIZE = 1152;
const YIELD_EVERY = 32;

export function floatToInt16(input) {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[i]));
    output[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return output;
}

async function loadEncoder() {
  const module = await import("../vendor/lamejs/lamejs.js");
  return module.Mp3Encoder;
}

function copyChunk(chunk, chunks) {
  if (!chunk || !chunk.length) return 0;
  const copy = new Uint8Array(chunk.length);
  copy.set(chunk);
  chunks.push(copy);
  return copy.length;
}

export async function encodeMp3(buffer, options = {}) {
  const bitrate = options.bitrate ?? 192;
  const channels = buffer.numberOfChannels >= 2 ? 2 : 1;
  const left = floatToInt16(buffer.getChannelData(0));
  const right = channels === 2 ? floatToInt16(buffer.getChannelData(1)) : null;
  const encoder = options.createEncoder
    ? options.createEncoder()
    : new (await loadEncoder())(channels, buffer.sampleRate, bitrate);

  const chunks = [];
  let bytes = 0;
  let lastPercent = -1;

  for (let offset = 0; offset < buffer.length; offset += FRAME_SIZE) {
    const end = Math.min(offset + FRAME_SIZE, buffer.length);
    const leftFrame = left.subarray(offset, end);
    const chunk =
      channels === 2
        ? encoder.encodeBuffer(leftFrame, right.subarray(offset, end))
        : encoder.encodeBuffer(leftFrame);
    bytes += copyChunk(chunk, chunks);

    const percent = Math.floor((end / buffer.length) * 100);
    if (options.onProgress && percent !== lastPercent) {
      lastPercent = percent;
      options.onProgress(percent);
    }
    if (offset && (offset / FRAME_SIZE) % YIELD_EVERY === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  bytes += copyChunk(encoder.flush(), chunks);
  const output = new Uint8Array(bytes);
  let position = 0;
  for (const chunk of chunks) {
    output.set(chunk, position);
    position += chunk.length;
  }
  options.onProgress?.(100);
  return output;
}

export function mp3Blob(bytes) {
  return new Blob([bytes], { type: "audio/mpeg" });
}
