import test from "node:test";
import assert from "node:assert/strict";

import { analyzeLyrics, classifySectionName, parseSectionTag } from "../assets/js/lyrics.js";
import { buildArrangement } from "../assets/js/composer.js";
import { encodeMidi } from "../assets/js/export.js";

const TAGGED = [
  "[Intro]",
  "[Verse | lo-fi]",
  "one two three",
  "four five six",
  "[Chorus: pop, synthwave]",
  "seven eight nine",
  "ten eleven twelve",
  "[Bridge | cinematic, half-time @90]",
  "thirteen fourteen",
  "[Outro]"
].join("\n");

test("parseSectionTag accepts pipe and colon and tempo tokens", () => {
  const pipe = parseSectionTag("Chorus | pop, synthwave @128");
  assert.equal(pipe.name, "Chorus");
  assert.deepEqual(pipe.styles, ["pop", "synthwave"]);
  assert.equal(pipe.tempo, 128);

  const colon = parseSectionTag("Verse: lo-fi, half-time");
  assert.equal(colon.name, "Verse");
  assert.deepEqual(colon.styles, ["lo-fi"]);
  assert.equal(colon.tempoMultiplier, 0.5);

  const plain = parseSectionTag("Outro");
  assert.equal(plain.name, "Outro");
  assert.deepEqual(plain.styles, []);
});

test("classifySectionName handles numbered and hyphenated names", () => {
  assert.equal(classifySectionName("Chorus 2"), "Chorus");
  assert.equal(classifySectionName("Pre-Chorus"), "Pre-Chorus");
  assert.equal(classifySectionName("post chorus"), "Post-Chorus");
  assert.equal(classifySectionName("weird thing"), "Section");
});

test("analyzeLyrics records structured sections without singing tags", () => {
  const analysis = analyzeLyrics(TAGGED);
  assert.equal(analysis.hasStructure, true);
  assert.equal(analysis.lineCount, 5);
  assert.equal(analysis.sectionCount, 5);
  assert.equal(analysis.sections[0].name, "Intro");
  assert.equal(analysis.sections[0].lines.length, 0);
  assert.equal(analysis.sections[1].name, "Verse");
  assert.deepEqual(analysis.sections[1].styles, ["lo-fi"]);
  assert.equal(analysis.sections[2].name, "Chorus");
  assert.deepEqual(analysis.sections[2].styles, ["pop", "synthwave"]);
  assert.equal(analysis.sections[3].tempo, 90);
  assert.equal(analysis.lines[0].sectionName, "Verse");
  assert.equal(analysis.lines[2].sectionName, "Chorus");
});

test("structured arrangement follows tags for bars and tempo", () => {
  const arrangement = buildArrangement({
    seed: "structure",
    presetId: "lofi",
    mode: "lyrics",
    lyrics: TAGGED,
    tempo: 120,
    bars: 64,
    voice: "none"
  });
  assert.equal(arrangement.bars, 20);
  assert.equal(arrangement.totalBeats, 80);
  assert.equal(arrangement.sections.length, 5);
  assert.deepEqual(
    arrangement.sections.map((section) => [section.name, section.bars, section.tempo]),
    [
      ["Intro", 4, 120],
      ["Verse", 4, 120],
      ["Chorus", 4, 120],
      ["Bridge", 4, 90],
      ["Outro", 4, 120]
    ]
  );
  assert.equal(arrangement.duration, 42 + 2 / 3);
  assert.equal(arrangement.tempoRange.min, 90);
  assert.equal(arrangement.tempoRange.max, 120);
  assert.ok(arrangement.structure?.hasStructure);
  assert.equal(arrangement.lyricsMeta.placedLines, 5);
  assert.equal(arrangement.lyricsMeta.overflowLines, 0);
});

test("beat and second maps stay consistent across tempo changes", () => {
  const arrangement = buildArrangement({
    seed: "timing",
    presetId: "lofi",
    lyrics: TAGGED,
    tempo: 120,
    mode: "instrumental",
    bars: 64
  });
  assert.equal(arrangement.beatToSeconds(0), 0);
  assert.equal(arrangement.beatToSeconds(arrangement.totalBeats), arrangement.duration);
  for (const beat of [0, 4, 16, 32, 48, 64, 79.5]) {
    const seconds = arrangement.beatToSeconds(beat);
    assert.ok(Math.abs(arrangement.secondsToBeat(seconds) - beat) < 1e-6, `beat ${beat}`);
  }
  const bridge = arrangement.sections.find((section) => section.name === "Bridge");
  assert.equal(arrangement.secondsPerBeatAt(bridge.startBeat + 1), 60 / 90);
});

test("tags-only text makes an instrumental arrangement with structure", () => {
  const arrangement = buildArrangement({
    seed: "instrumental-tags",
    mode: "instrumental",
    lyrics: "[Intro]\n[Drop | synthwave]\n[Outro]",
    bars: 64
  });
  assert.equal(arrangement.mode, "instrumental");
  assert.equal(arrangement.lyricsMeta, null);
  assert.deepEqual(
    arrangement.sections.map((section) => section.name),
    ["Intro", "Drop", "Outro"]
  );
  assert.ok(arrangement.parts.melody.length > 0);
});

test("MIDI emits a tempo event for each tempo change", () => {
  const arrangement = buildArrangement({
    seed: "midi-tempo",
    presetId: "lofi",
    lyrics: TAGGED,
    tempo: 120,
    mode: "instrumental",
    bars: 64
  });
  const bytes = encodeMidi(arrangement);
  let count = 0;
  for (let index = 0; index < bytes.length - 3; index += 1) {
    if (bytes[index] === 0xff && bytes[index + 1] === 0x51 && bytes[index + 2] === 0x03) {
      count += 1;
    }
  }
  assert.equal(count, 3, "120 BPM, 90 BPM at the bridge, 120 BPM at the outro");
});
