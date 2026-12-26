import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(process.cwd());
const errors = [];
const notes = [];

function fail(message) {
  errors.push(message);
}

function read(relative) {
  const file = join(root, relative);
  if (!existsSync(file)) {
    fail(`Missing file: ${relative}`);
    return "";
  }
  return readFileSync(file, "utf8");
}

function walk(directory, output = []) {
  for (const entry of readdirSync(directory)) {
    if (entry === "node_modules" || entry === "_site" || entry === ".git") continue;
    const full = join(directory, entry);
    if (statSync(full).isDirectory()) walk(full, output);
    else output.push(full);
  }
  return output;
}

function wavInfo(file) {
  const buf = readFileSync(file);
  if (buf.length < 44 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    return null;
  }
  let offset = 12;
  let fmt = null;
  let dataLength = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (body + size > buf.length) return null;
    if (id === "fmt " && size >= 16) {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14)
      };
    } else if (id === "data") {
      dataLength = size;
    }
    offset = body + size + (size % 2);
  }
  if (!fmt || !dataLength || fmt.format !== 1 || fmt.channels < 1 || fmt.bits !== 16) return null;
  return { ...fmt, frames: dataLength / (2 * fmt.channels) };
}

const required = [
  "index.html",
  "manifest.webmanifest",
  "sw.js",
  "package.json",
  "README.md",
  "LICENSE",
  "THIRD_PARTY.md",
  "PROJECT.md",
  "project.json",
  ".nojekyll",
  "assets/favicon.svg",
  "assets/css/theme.css",
  "assets/css/studio.css",
  "assets/css/song-garden.css",
  "assets/audio/voices/manifest.json",
  "assets/audio/voices/female-ref.mp3",
  "assets/audio/voices/male-ref.mp3",
  "assets/js/ai.js",
  "assets/js/app.js",
  "assets/js/flip.js",
  "assets/js/lyricist.js",
  "assets/js/lyrics.js",
  "assets/js/melody.js",
  "assets/js/phonemes.js",
  "assets/js/preview.js",
  "assets/js/voice.js",
  "assets/js/state.js",
  "assets/js/ui.js",
  "assets/vendor/lamejs/lamejs.js",
  "assets/vendor/lamejs/LICENSE",
  "assets/vendor/lamejs/COPYING.LESSER",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png",
  "assets/icons/og.png",
  "01-concept/concept.md",
  "02-music-design/music-design.md",
  "03-arrangement/arrangement.md",
  "04-documentation/production-report.md",
  "05-review/review.md"
];
for (const file of required) {
  if (!existsSync(join(root, file))) fail(`Missing required file: ${file}`);
}

const html = read("index.html");
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const seen = new Set();
for (const id of ids) {
  if (seen.has(id)) fail(`Duplicate id in index.html: ${id}`);
  seen.add(id);
}

const localReferences = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
for (const reference of localReferences) {
  if (!reference || reference.startsWith("#")) continue;
  if (/^(?:https?:|mailto:|tel:|data:|javascript:|\/\/)/i.test(reference)) continue;
  if (reference.startsWith("/")) fail(`Root-relative reference breaks project Pages: ${reference}`);
  const clean = reference.split(/[?#]/)[0];
  if (!existsSync(join(root, clean))) fail(`HTML reference does not exist: ${reference}`);
}

const css =
  read("assets/css/theme.css") +
  read("assets/css/studio.css") +
  read("assets/css/song-garden.css");
if (!/\[hidden\]\s*\{\s*display:\s*none/.test(css)) {
  fail("CSS must force [hidden] { display: none } so hidden controls stay hidden.");
}
for (const match of css.matchAll(/url\(([^)]+)\)/g)) {
  const reference = match[1].trim().replace(/^["']|["']$/g, "");
  if (/^(?:data:|https?:|\/\/|#)/i.test(reference)) continue;
  if (!existsSync(join(root, "assets/css", reference.split(/[?#]/)[0]))) {
    fail(`CSS reference does not exist: ${reference}`);
  }
}

const app = read("assets/js/app.js");
const referencedIds = new Set([...app.matchAll(/\$\("#([A-Za-z0-9_-]+)"/g)].map((match) => match[1]));
const htmlIds = new Set(ids);
for (const id of referencedIds) {
  if (!htmlIds.has(id)) fail(`app.js references missing element id: #${id}`);
}

const jsFiles = walk(join(root, "assets/js"));
for (const file of jsFiles) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(/(?:from|import)\s+"([^"]+)"/g)) {
    const specifier = match[1];
    if (!specifier.startsWith(".")) continue;
    const target = resolve(dirname(file), specifier);
    if (!existsSync(target)) fail(`Unresolved import in ${file.replace(root + "/", "")}: ${specifier}`);
  }
  const relative = file.replace(root + "/", "");
  if (/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(source)) {
    if (relative === "assets/js/neural-voice.js") {
      if (/\b(?:XMLHttpRequest|WebSocket|sendBeacon)\b/.test(source)) {
        fail(`Unsupported runtime network API found in ${relative}; only local fetch is allowed.`);
      } else if (/["'`](?:https?:)?\/\//.test(source)) {
        fail(`Remote URL literal found in ${relative}; the voice bank must load locally.`);
      }
    } else if (relative === "assets/js/ai.js") {
      if (/\b(?:XMLHttpRequest|WebSocket|sendBeacon)\b/.test(source)) {
        fail(`Unsupported runtime network API found in ${relative}; only opt-in fetch is allowed.`);
      }
    } else {
      fail(`Runtime network API found in ${relative}; only the local voice bank and the opt-in AI lyric client may use the network.`);
    }
  }
  if (/(?:from|import)\s*\(\s*["'`]https?:/.test(source)) {
    fail(`Remote module import found in ${file.replace(root + "/", "")}; the studio must stay on-device.`);
  }
  const syntax = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (syntax.status !== 0) {
    const detail = (syntax.stderr || "").split("\n").find((line) => line.includes("Error")) || "syntax error";
    fail(`Syntax error in ${file.replace(root + "/", "")}: ${detail.trim()}`);
  }
}

let manifest = null;
try {
  manifest = JSON.parse(read("manifest.webmanifest"));
} catch (error) {
  fail(`manifest.webmanifest is not valid JSON: ${error.message}`);
}
if (manifest) {
  for (const key of ["name", "short_name", "start_url", "display", "icons"]) {
    if (!(key in manifest)) fail(`manifest.webmanifest is missing "${key}"`);
  }
  for (const icon of manifest.icons || []) {
    if (!existsSync(join(root, icon.src))) fail(`Manifest icon does not exist: ${icon.src}`);
  }
}

const serve = read("scripts/serve.mjs");
if (!/\.mp3["']?\s*:\s*["']audio\/mpeg/.test(serve)) {
  fail('scripts/serve.mjs must map ".mp3" to "audio/mpeg" so Flip It reference samples play locally.');
}
if (!/\.wav["']?\s*:\s*["']audio\/wav/.test(serve)) {
  fail('scripts/serve.mjs must map ".wav" to "audio/wav" so the local neural voice bank can load.');
}

let voiceManifest = null;
try {
  voiceManifest = JSON.parse(read("assets/audio/voices/manifest.json"));
} catch (error) {
  fail(`assets/audio/voices/manifest.json is not valid JSON: ${error.message}`);
}
if (voiceManifest) {
  const voiceEntries = Object.entries(voiceManifest.voices || {});
  if (!voiceEntries.length) fail("voice manifest has no reference voices");
  for (const [id, entry] of voiceEntries) {
    if (!entry || typeof entry.file !== "string" || !entry.file) {
      fail(`voice manifest entry "${id}" is missing a file`);
      continue;
    }
    if (/^(?:https?:|\/\/)/i.test(entry.file)) {
      fail(`voice manifest entry "${id}" must use a local file`);
      continue;
    }
    if (!existsSync(join(root, "assets/audio/voices", entry.file))) {
      fail(`voice manifest file does not exist: ${entry.file}`);
    }
  }
  for (const [id, entry] of Object.entries(voiceManifest.derived || {})) {
    if (!entry || !voiceManifest.voices?.[entry.from]) {
      fail(`derived voice "${id}" must reference an existing voice`);
    }
  }
}

const neuralShellFiles = ["assets/audio/neural/manifest.json"];
let neuralManifest = null;
try {
  neuralManifest = JSON.parse(read("assets/audio/neural/manifest.json"));
} catch (error) {
  fail(`assets/audio/neural/manifest.json is not valid JSON: ${error.message}`);
}
if (neuralManifest) {
  const voices = Object.entries(neuralManifest.voices || {});
  if (!voices.length) fail("neural voice manifest has no voices");
  for (const name of ["female", "male"]) {
    if (!neuralManifest.voices?.[name]) fail(`neural voice manifest is missing "${name}"`);
  }
  const sampleRate = Number(neuralManifest.sampleRate);
  if (!Number.isFinite(sampleRate) || sampleRate < 8000) fail("neural voice manifest has an invalid sampleRate");
  for (const key of ["engine", "credit", "source", "license", "phonemizer"]) {
    if (typeof neuralManifest[key] !== "string" || !neuralManifest[key].trim()) {
      fail(`neural voice manifest is missing "${key}"`);
    }
  }
  const checkRange = (unit, length, label) => {
    if (!unit || !Number.isInteger(unit.offset) || !Number.isInteger(unit.length)) {
      fail(`${label} has a non-integer offset or length`);
      return false;
    }
    if (unit.offset < 0 || unit.length < 1 || unit.offset + unit.length > length) {
      fail(`${label} is out of range`);
      return false;
    }
    if (!(Number(unit.gain) > 0)) {
      fail(`${label} has an invalid gain`);
      return false;
    }
    return true;
  };
  for (const [name, voice] of voices) {
    if (!voice || typeof voice !== "object") {
      fail(`neural voice "${name}" is invalid`);
      continue;
    }
    if (typeof voice.file !== "string" || !/^[A-Za-z0-9._-]+\.wav$/.test(voice.file)) {
      fail(`neural voice "${name}" must use a local .wav file`);
      continue;
    }
    const relative = `assets/audio/neural/${voice.file}`;
    neuralShellFiles.push(relative);
    if (!existsSync(join(root, relative))) {
      fail(`neural voice bank file does not exist: ${relative}`);
      continue;
    }
    const info = wavInfo(join(root, relative));
    if (!info) {
      fail(`neural voice bank is not a 16-bit PCM WAV: ${relative}`);
      continue;
    }
    if (info.channels !== 1 || info.bits !== 16) fail(`neural voice bank must be mono 16-bit PCM: ${relative}`);
    if (info.sampleRate !== sampleRate || Number(voice.sampleRate) !== sampleRate) {
      fail(`neural voice bank sample rate mismatch: ${relative}`);
    }
    if (!voice.vowels || !voice.units) {
      fail(`neural voice "${name}" is missing vowels or consonants`);
      continue;
    }
    for (const key of neuralManifest.vowels || []) {
      if (!Array.isArray(voice.vowels[key]) || !voice.vowels[key].length) {
        fail(`neural voice "${name}" is missing vowel "${key}"`);
      }
    }
    for (const [key, list] of Object.entries(voice.vowels)) {
      if (!Array.isArray(list) || !list.length) {
        fail(`neural voice "${name}" vowel "${key}" is empty`);
        continue;
      }
      for (const unit of list) {
        if (!checkRange(unit, info.frames, `neural voice "${name}" vowel "${key}"`)) continue;
        if (!(Number(unit.hz) > 0) || !Number.isFinite(Number(unit.midi))) {
          fail(`neural voice "${name}" vowel "${key}" needs pitch metadata`);
        }
      }
    }
    for (const [key, unit] of Object.entries(voice.units)) {
      if (!checkRange(unit, info.frames, `neural voice "${name}" consonant "${key}"`)) continue;
      if (unit.kind && unit.kind !== "consonant") fail(`neural voice "${name}" unit "${key}" has the wrong kind`);
    }
  }
}

const sw = read("sw.js");
const shellMatch = sw.match(/const SHELL = \[([\s\S]*?)\];/);
if (!shellMatch) fail("sw.js does not declare a SHELL array");
else {
  for (const match of shellMatch[1].matchAll(/"([^"]+)"/g)) {
    const entry = match[1];
    if (entry === "./") continue;
    if (!existsSync(join(root, entry))) fail(`Service worker shell file does not exist: ${entry}`);
  }
  for (const file of readdirSync(join(root, "assets/js"))) {
    if (!file.endsWith(".js")) continue;
    const entry = `assets/js/${file}`;
    if (!shellMatch[1].includes(`"${entry}"`)) fail(`Service worker shell is missing app module: ${entry}`);
  }
  for (const entry of neuralShellFiles) {
    if (!shellMatch[1].includes(`"${entry}"`)) fail(`Service worker shell is missing neural voice asset: ${entry}`);
  }
}

try {
  const pkg = JSON.parse(read("package.json"));
  for (const script of ["serve", "check", "test", "build", "icons"]) {
    if (!pkg.scripts || !pkg.scripts[script]) fail(`package.json is missing the "${script}" script`);
  }
} catch (error) {
  fail(`package.json is not valid JSON: ${error.message}`);
}

try {
  const project = JSON.parse(read("project.json"));
  for (const key of ["name", "slug", "type", "status"]) {
    if (!(key in project)) fail(`project.json is missing "${key}"`);
  }
} catch (error) {
  fail(`project.json is not valid JSON: ${error.message}`);
}

if (!existsSync(join(root, ".nojekyll"))) fail("Missing .nojekyll for GitHub Pages");

notes.push(`${jsFiles.length} modules`);
notes.push(`${ids.length} ids`);
notes.push(`${localReferences.length} local references`);

if (errors.length) {
  console.error(`Check failed with ${errors.length} issue${errors.length === 1 ? "" : "s"}:`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Checks passed · ${notes.join(" · ")}`);
