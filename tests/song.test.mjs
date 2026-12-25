import test from "node:test";
import assert from "node:assert/strict";

import { FULL_SONG_BARS, expandToFullSong, fullSongSummary } from "../assets/js/song.js";
import { buildArrangement, flatten } from "../assets/js/composer.js";

const SONG = [
  "first line of the verse",
  "second line of the verse",
  "third line of the verse",
  "fourth line of the verse",
  "",
  "chorus one here",
  "chorus two here",
  "chorus three here",
  "chorus four here",
  "",
  "second verse line one",
  "second verse line two",
  "second verse line three",
  "second verse line four",
  "",
  "bridge line one",
  "bridge line two",
  "bridge line three",
  "bridge line four"
].join("\n");

function sectionTags(text) {
  return text
    .split("\n")
    .filter((line) => /^\[[^\]]*\]$/.test(line.trim()))
    .map((line) => line.trim().slice(1, -1).split(":")[0].trim());
}

test("expandToFullSong builds a Suno-like 64-bar form the composer places exactly", () => {
  const text = expandToFullSong(SONG);
  const summary = fullSongSummary(SONG);
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "female",
    lyrics: text,
    bars: FULL_SONG_BARS
  });
  assert.equal(arrangement.mode, "lyrics");
  assert.equal(arrangement.bars, FULL_SONG_BARS);
  assert.equal(summary.bars, arrangement.bars);
  assert.equal(summary.sections, arrangement.sections.length);
  assert.equal(arrangement.lyricsMeta.overflowLines, 0);
  assert.ok(arrangement.parts.vocals.length > 60, "the vocal lane has notes");
  const kinds = arrangement.sections.map((section) => section.kind);
  assert.deepEqual(kinds, [
    "Intro",
    "Verse",
    "Chorus",
    "Verse",
    "Chorus",
    "Bridge",
    "Instrumental",
    "Chorus",
    "Outro"
  ]);
  const chorus = arrangement.sections
    .filter((section) => section.kind === "Chorus")
    .map((section) => (section.lines || []).map((line) => line.text));
  assert.equal(chorus.length, 3);
  for (const lines of chorus) {
    assert.deepEqual(lines, ["chorus one here", "chorus two here", "chorus three here", "chorus four here"]);
  }
});

test("repeated chorus sections share the same melody and rhythm", () => {
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "female",
    lyrics: expandToFullSong(SONG),
    bars: FULL_SONG_BARS
  });
  const signature = (section) =>
    arrangement.parts.melody
      .filter((note) => note.beat >= section.startBeat && note.beat < section.startBeat + section.beats)
      .map((note) => `${note.beat - section.startBeat}:${note.midi}:${note.dur.toFixed(3)}`)
      .join("|");
  const choruses = arrangement.sections.filter((section) => section.kind === "Chorus");
  assert.ok(choruses.length >= 2);
  const signatures = new Set(choruses.map(signature));
  assert.equal(signatures.size, 1, "every chorus repeats the same hook");
  assert.ok(signature(choruses[0]).length > 0);
});

test("expandToFullSong keeps short stanzas intact and repeats whole stanzas to fill 64 bars", () => {
  const input = "one short line\nanother short line\n\nchorus one\nchorus two";
  const text = expandToFullSong(input);
  const summary = fullSongSummary(input);
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "male",
    lyrics: text,
    bars: FULL_SONG_BARS
  });
  assert.equal(arrangement.bars, FULL_SONG_BARS);
  assert.equal(summary.bars, FULL_SONG_BARS);
  assert.equal(arrangement.lyricsMeta.overflowLines, 0);
  assert.ok(arrangement.parts.vocals.length > 0);
  const chorusLines = arrangement.sections
    .filter((section) => section.kind === "Chorus")
    .map((section) => (section.lines || []).map((line) => line.text));
  assert.ok(chorusLines.length >= 2);
  for (const lines of chorusLines) {
    assert.deepEqual(lines, ["chorus one", "chorus two"], "lines are not cycled or padded");
  }
});

test("expandToFullSong detects a repeated stanza as the chorus without tags", () => {
  const input = [
    "verse one alpha",
    "verse one beta",
    "",
    "hook line one",
    "hook line two",
    "",
    "verse two gamma",
    "verse two delta",
    "",
    "hook line one",
    "hook line two"
  ].join("\n");
  const text = expandToFullSong(input);
  const arrangement = buildArrangement({ mode: "lyrics", voice: "female", lyrics: text, bars: 64 });
  const kinds = arrangement.sections.map((section) => section.kind);
  assert.ok(kinds.includes("Chorus"));
  assert.ok(!kinds.includes("Bridge"), "a repeated hook leaves no stray bridge");
  const chorus = arrangement.sections.find((section) => section.kind === "Chorus");
  assert.deepEqual(
    chorus.lines.map((line) => line.text),
    ["hook line one", "hook line two"]
  );
});

test("expandToFullSong splits a long stanza into sections without losing words", () => {
  const lines = Array.from({ length: 9 }, (_, index) => `line number ${index + 1} here`);
  const input = lines.join("\n");
  const text = expandToFullSong(input);
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "choir",
    lyrics: text,
    bars: FULL_SONG_BARS
  });
  assert.equal(arrangement.bars, FULL_SONG_BARS);
  assert.equal(arrangement.lyricsMeta.overflowLines, 0);
  const sung = new Set(
    arrangement.sections.flatMap((section) => (section.lines || []).map((line) => line.text))
  );
  for (const line of lines) {
    assert.ok(sung.has(line), `keeps "${line}"`);
  }
});

test("expandToFullSong uses tags as role, style, tempo and pre-chorus hints", () => {
  const input = [
    "[Verse: pop, synthwave @120]",
    "first line one",
    "first line two",
    "",
    "[Pre-Chorus]",
    "build line one",
    "build line two",
    "",
    "[Chorus]",
    "hook one",
    "hook two",
    "hook three",
    "hook four",
    "",
    "[Verse]",
    "second one",
    "second two",
    "",
    "[Bridge]",
    "bridge one",
    "bridge two",
    "",
    "[Outro]",
    "outro one",
    "outro two"
  ].join("\n");
  const text = expandToFullSong(input);
  assert.match(text, /^\[Intro: pop, synthwave @120\]/);
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "female",
    lyrics: text,
    bars: FULL_SONG_BARS
  });
  const kinds = arrangement.sections.map((section) => section.kind);
  assert.ok(arrangement.bars >= 64 && arrangement.bars <= 96);
  assert.ok(kinds.includes("Pre-Chorus"));
  assert.ok(kinds.includes("Bridge"));
  assert.equal(kinds[kinds.length - 1], "Outro");
  assert.equal(
    arrangement.sections.find((section) => section.kind === "Verse").tempo,
    120
  );
  assert.ok(arrangement.sections.some((section) => section.styles?.includes("pop")));
  const outro = arrangement.sections[arrangement.sections.length - 1];
  assert.deepEqual(
    outro.lines.map((line) => line.text),
    ["outro one", "outro two"]
  );
  assert.equal(sectionTags(text).filter((tag) => tag === "Pre-Chorus").length >= 2, true);
});

test("expandToFullSong stays within the song-text character budget", () => {
  const lines = Array.from({ length: 4 }, () => "a very long lyric line ".repeat(12).trim());
  const input = lines.join("\n");
  const text = expandToFullSong(input);
  const summary = fullSongSummary(input);
  assert.ok(text.length <= 4000, `expanded text is ${text.length} characters`);
  assert.equal(summary.text, text);
  assert.ok(summary.bars >= 64 && summary.bars <= 128);
  assert.equal(summary.sections, sectionTags(text).length);
});

test("expandToFullSong returns an empty string for empty input", () => {
  assert.equal(expandToFullSong("   \n\n  "), "");
  assert.equal(fullSongSummary("").text, "");
});

test("full-song sections double chorus vocals and vary rhythms by section kind", () => {
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "female",
    lyrics: expandToFullSong(SONG),
    bars: FULL_SONG_BARS,
    presetId: "synthwave"
  });
  const chorus = arrangement.sections.find((section) => section.kind === "Chorus");
  const verse = arrangement.sections.find((section) => section.kind === "Verse");
  const bridge = arrangement.sections.find((section) => section.kind === "Bridge");
  const instrumental = arrangement.sections.find((section) => section.kind === "Instrumental");
  const inSection = (note, section) =>
    note.beat >= section.startBeat && note.beat < section.startBeat + section.beats;
  const localBeats = (part, section, type) =>
    new Set(
      arrangement.parts[part]
        .filter((note) => inSection(note, section) && (!type || note.type === type))
        .map((note) => Number((((note.beat - section.startBeat) % 4 + 4) % 4).toFixed(3)))
    );
  assert.ok(localBeats("chords", chorus).has(1.5));
  assert.ok(localBeats("chords", chorus).has(3.5));
  assert.ok(localBeats("chords", verse).has(2.5));
  assert.ok(localBeats("chords", instrumental).has(3.5));
  assert.ok(localBeats("chords", bridge).has(2.5));
  const count = (part, section) =>
    arrangement.parts[part].filter((note) => inSection(note, section)).length;
  assert.ok(count("arp", chorus) > count("arp", verse));
  assert.ok(count("bass", chorus) > count("bass", verse));

  const sectionAt = (beat) => {
    let cursor = 0;
    for (const section of arrangement.sections) {
      const end = cursor + section.beats;
      if (beat < end - 1e-9) return section;
      cursor = end;
    }
    return arrangement.sections.at(-1);
  };
  const chorusNotes = arrangement.parts.vocals.filter((note) => sectionAt(note.beat).kind === "Chorus");
  const verseNotes = arrangement.parts.vocals.filter((note) => sectionAt(note.beat).kind === "Verse");
  assert.ok(chorusNotes.length > 0 && verseNotes.length > 0);
  assert.ok(chorusNotes.every((note) => note.double === true));
  assert.ok(verseNotes.every((note) => note.double === false));
  assert.ok(arrangement.parts.harmony.every((note) => note.double === false));
  const vocalEvents = flatten(arrangement).filter((event) => event.part === "vocals");
  assert.ok(
    vocalEvents.filter((event) => sectionAt(event.beat).kind === "Chorus").every((event) => event.double === true)
  );
  assert.ok(
    vocalEvents.filter((event) => sectionAt(event.beat).kind !== "Chorus").every((event) => !event.double)
  );
  const harmonyEvents = flatten(arrangement).filter((event) => event.part === "harmony");
  assert.ok(harmonyEvents.every((event) => !event.double));
});

test("expandToFullSong normalizes CRLF/BOM and honours numbered, instrumental and styled tags", () => {
  const input = [
    "\uFEFF[Verse]",
    "first verse line",
    "second verse line",
    "",
    "[Chorus 1: synthwave @128]",
    "hook line one",
    "hook line two",
    "",
    "[Instrumental]",
    "",
    "[Chorus 2]",
    "hook line one",
    "hook line two",
    "",
    "[Bridge]",
    "bridge line one",
    "bridge line two",
    "",
    "[Outro]",
    "outro line"
  ].join("\r\n");
  const text = expandToFullSong(input);
  const summary = fullSongSummary(input);
  assert.ok(!text.includes("\r"), "line endings are normalized");
  assert.equal(text, summary.text);
  assert.equal(summary.sections, sectionTags(text).length);
  assert.ok(summary.bars >= 64 && summary.bars <= 96, `bars ${summary.bars} stay in the soft range`);
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "female",
    lyrics: text,
    bars: FULL_SONG_BARS
  });
  const kinds = arrangement.sections.map((section) => section.kind);
  assert.ok(kinds.includes("Instrumental"), "the instrumental tag becomes a break");
  assert.equal(kinds.at(-1), "Outro");
  const choruses = arrangement.sections.filter((section) => section.kind === "Chorus");
  assert.ok(choruses.length >= 3, "numbered choruses repeat the hook");
  for (const chorus of choruses) {
    assert.deepEqual(
      chorus.lines.map((line) => line.text),
      ["hook line one", "hook line two"]
    );
    assert.equal(chorus.tempo, 128);
    assert.ok(chorus.styles.includes("synthwave"));
  }
  const outro = arrangement.sections.at(-1);
  assert.deepEqual(outro.lines.map((line) => line.text), ["outro line"]);
});

test("expandToFullSong stays deterministic and bounded for a very long multi-stanza song", () => {
  const stanzas = [];
  for (let stanza = 0; stanza < 12; stanza += 1) {
    stanzas.push(
      [
        `verse ${stanza} starts with a long descriptive line that keeps going and going`,
        `verse ${stanza} second line also carries plenty of words for the budget`,
        `verse ${stanza} third line drifts across the page without stopping soon`,
        `verse ${stanza} final line closes the stanza with more syllables than needed`
      ].join("\n")
    );
  }
  const input = stanzas.join("\n\n");
  const a = expandToFullSong(input);
  const b = expandToFullSong(input);
  const summary = fullSongSummary(input);
  assert.equal(a, b, "expansion is deterministic");
  assert.equal(a, summary.text);
  assert.ok(a.length <= 4000, `expanded text is ${a.length} characters`);
  assert.ok(summary.bars >= 64 && summary.bars <= 128, `bars ${summary.bars} within hard cap`);
  assert.equal(summary.sections, sectionTags(a).length);
  assert.ok(summary.lines > 0);
});

test("full-song arrangement lifts choruses and thins verses and bridge", () => {
  const arrangement = buildArrangement({
    mode: "lyrics",
    voice: "female",
    lyrics: expandToFullSong(SONG),
    bars: FULL_SONG_BARS,
    presetId: "synthwave"
  });
  const firstOf = (kind) => arrangement.sections.find((section) => section.kind === kind);
  const verse = firstOf("Verse");
  const chorus = firstOf("Chorus");
  const bridge = firstOf("Bridge");
  const instrumental = firstOf("Instrumental");
  assert.ok(verse && chorus && bridge && instrumental);
  const count = (section, part, type) =>
    arrangement.parts[part].filter(
      (note) =>
        note.beat >= section.startBeat &&
        note.beat < section.startBeat + section.beats &&
        (!type || note.type === type)
    ).length;
  assert.equal(count(verse, "drums", "crash"), 0);
  assert.ok(count(chorus, "drums", "crash") > 0);
  assert.ok(count(chorus, "drums") > count(verse, "drums"));
  assert.ok(count(verse, "drums") > 0);
  assert.ok(count(chorus, "chords") > count(verse, "chords"));
  assert.ok(count(bridge, "bass") * 2 <= count(chorus, "bass"));
  assert.ok(count(instrumental, "drums") > 0);
});
