import test from "node:test";
import assert from "node:assert/strict";

import { LYRICIST_THEMES, normalizeLyricStyles, writeSongLyrics } from "../assets/js/lyricist.js";
import { analyzeLyrics } from "../assets/js/lyrics.js";
import { expandToFullSong, fullSongSummary } from "../assets/js/song.js";

function sectionTexts(text) {
  const sections = [];
  let current = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (/^\[[^\]]+\]$/.test(line)) {
      current = { tag: line, lines: [] };
      sections.push(current);
    } else if (line && current) {
      current.lines.push(line);
    } else if (!line) {
      current = null;
    }
  }
  return sections;
}

test("writeSongLyrics is deterministic for the same prompt, styles and seed", () => {
  const options = { prompt: "rainy lo-fi study", genres: ["Lo-fi"], tempo: 76, seed: "" };
  const first = writeSongLyrics(options);
  const second = writeSongLyrics({ ...options });
  assert.equal(first, second);

  const otherPrompt = writeSongLyrics({ ...options, prompt: "neon city drive" });
  assert.notEqual(first, otherPrompt);

  const seeded = writeSongLyrics({ ...options, seed: "take-two" });
  assert.notEqual(first, seeded);
  assert.equal(seeded, writeSongLyrics({ ...options, seed: "take-two" }));
});

test("writeSongLyrics emits a tagged song the full-song composer accepts", () => {
  const text = writeSongLyrics({ prompt: "dreamy cosmic night", genres: ["Ambient", "Dreamy"], tempo: 60 });
  assert.ok(text.length <= 4000);
  assert.match(text, /^\[Intro\]/);
  assert.match(text, /\[Verse 1 \| Ambient, Dreamy\]/);
  assert.match(text, /\[Pre-Chorus\]/);
  assert.match(text, /\[Chorus: Ambient, Dreamy\]/);
  assert.match(text, /\[Verse 2 \| Ambient, Dreamy\]/);
  assert.match(text, /\[Bridge \| Ambient, Dreamy\]/);
  assert.match(text, /\[Outro\]/);

  const summary = fullSongSummary(text);
  assert.ok(summary.sections >= 9);
  assert.ok(summary.lines >= 25);
  assert.ok(summary.bars >= 64);
  assert.ok(summary.text.length > 0);

  const expanded = expandToFullSong(text);
  assert.ok(expanded.length > 0);
  assert.ok(expanded.length <= 4000);
  assert.equal(analyzeLyrics(expanded).lineCount > 0, true);
  assert.equal(analyzeLyrics(text).sections.length >= 9, true);
});

test("every chorus repeats exactly and each section carries lyrics", () => {
  for (const theme of LYRICIST_THEMES) {
    const text = writeSongLyrics({ prompt: theme.keywords[0], genres: [], tempo: 80 });
    assert.ok(text.length > 200, `${theme.id} should write a full song`);
    assert.ok(text.length <= 4000, `${theme.id} should stay inside the text cap`);
    const sections = sectionTexts(text);
    const choruses = sections.filter((section) => /^\[Chorus/.test(section.tag));
    assert.equal(choruses.length, 3, `${theme.id} has three choruses`);
    assert.deepEqual(choruses[1].lines, choruses[0].lines);
    assert.deepEqual(choruses[2].lines, choruses[0].lines);
    assert.equal(choruses[0].lines.length, 4);
    for (const section of sections) {
      if (section.tag.startsWith("[Outro]")) assert.ok(section.lines.length >= 1);
    }
    const lyricsSections = sections.filter((section) => !/^\[(Intro|Outro)/.test(section.tag));
    for (const section of lyricsSections) {
      assert.ok(section.lines.length >= 2, `${theme.id} ${section.tag} needs lyrics`);
    }
    const allLyricLines = sections.flatMap((section) => section.lines);
    assert.ok(allLyricLines.every((line) => line.length > 0 && line.length < 80));
  }
});

test("prompt keywords steer the lyric writer toward a matching theme", () => {
  const neon = writeSongLyrics({ prompt: "neon city drive at midnight", genres: [], tempo: 100 });
  assert.match(neon, /neon/i);
  assert.match(neon, /\[Chorus: Synthwave\]/);

  const rain = writeSongLyrics({ prompt: "rainy coffee study session", genres: ["Lo-fi"], tempo: 72 });
  assert.match(rain, /rain/i);
  assert.match(rain, /window/i);

  const stars = writeSongLyrics({ prompt: "dreamy cosmic space float", genres: [], tempo: 60 });
  assert.match(stars, /starlight|star|gravity|clouds/i);

  const summer = writeSongLyrics({ prompt: "sunny beach holiday", genres: [], tempo: 104 });
  assert.match(summer, /sun|summer|salt/i);

  const workout = writeSongLyrics({ prompt: "upbeat workout party energy", genres: [], tempo: 128 });
  assert.match(workout, /speakers|bassline|floor|lights/i);
});

test("normalizeLyricStyles resolves ids, style names and falls back to Lo-fi", () => {
  assert.deepEqual(normalizeLyricStyles({ genres: ["synthwave", "Dreamy"], prompt: "rain" }), ["Synthwave", "Dreamy"]);
  assert.deepEqual(normalizeLyricStyles({ prompt: "rainy lo-fi night", genres: [] }), ["Lo-fi", "Synthwave"]);
  assert.deepEqual(normalizeLyricStyles({ genres: ["unknown-style"], presetName: "Pop" }), ["Pop"]);
  assert.deepEqual(normalizeLyricStyles({}), ["Lo-fi"]);
  assert.deepEqual(normalizeLyricStyles({ genres: ["synthwave", "pop", "ambient", "chill"] }), ["Synthwave", "Pop"]);
});

test("writeSongLyrics handles an empty prompt and unknown styles", () => {
  const text = writeSongLyrics({});
  assert.match(text, /\[Verse 1 \| Lo-fi\]/);
  assert.match(text, /\[Chorus: Lo-fi\]/);
  assert.ok(expandToFullSong(text).length > 0);

  const custom = writeSongLyrics({ prompt: "zzzz", genres: ["nonsense"], presetName: "Jazzhop" });
  assert.match(custom, /\[Verse 1 \| Lo-fi\]/);

  const mixed = writeSongLyrics({ prompt: "zzzz", genres: ["nonsense", "Pop"] });
  assert.match(mixed, /\[Verse 1 \| Pop\]/);
});

test("writeSongLyrics varies verses while keeping the chorus hook stable", () => {
  const text = writeSongLyrics({ prompt: "late night highway drive home", genres: ["Cinematic"], tempo: 88 });
  const sections = sectionTexts(text);
  const verseOne = sections.find((section) => section.tag.startsWith("[Verse 1"));
  const verseTwo = sections.find((section) => section.tag.startsWith("[Verse 2"));
  assert.equal(verseOne.lines.length, 4);
  assert.equal(verseTwo.lines.length, 4);
  assert.deepEqual(verseOne.lines, [...new Set(verseOne.lines)]);
  assert.deepEqual(verseTwo.lines, [...new Set(verseTwo.lines)]);
  const overlap = verseOne.lines.filter((line) => verseTwo.lines.includes(line));
  assert.equal(overlap.length, 0);
});
