import { hashString } from "./seed.js";
import { syllablePhonemes } from "./voice.js";

function stripWord(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9'-]/g, "")
    .replace(/^[-']+|[-']+$/g, "");
}

export function countSyllables(word) {
  const text = stripWord(word);
  if (!text) return 0;
  if (text.includes("-")) {
    return text
      .split("-")
      .filter(Boolean)
      .reduce((sum, part) => sum + countSyllables(part), 0);
  }
  if (/^[0-9]+$/.test(text)) return 1;

  let normalized = text.replace(/'/g, "");
  if (normalized.length <= 2) return 1;
  if (normalized.endsWith("e") && !/[aeiouy]e$/.test(normalized)) {
    normalized = normalized.slice(0, -1);
  }

  const groups = normalized.match(/[aeiouy]+/g);
  let count = groups ? groups.length : 0;
  if (/[^aeiouy]le$/.test(text)) count += 1;
  return Math.max(1, count);
}

export function analyzeLine(line) {
  const text = String(line ?? "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const stress = [];
  const vowels = [];
  const syllableTokens = [];
  const phonemes = [];
  let syllables = 0;
  for (const word of words) {
    const count = countSyllables(word);
    const details = syllablePhonemes(word, count);
    syllables += count;
    for (let i = 0; i < count; i += 1) {
      const detail = details[i] || { token: "", vowel: "schwa", onset: [], coda: [] };
      stress.push(i === 0);
      vowels.push(detail.vowel ?? "schwa");
      syllableTokens.push(detail.token ?? "");
      phonemes.push({
        token: detail.token ?? "",
        vowel: detail.vowel ?? "schwa",
        onset: Array.isArray(detail.onset) ? detail.onset.slice() : [],
        coda: Array.isArray(detail.coda) ? detail.coda.slice() : []
      });
    }
  }
  return { text, words, syllables, stress, vowels, syllableTokens, phonemes };
}

const SECTION_ALIASES = [
  ["pre chorus", "Pre-Chorus"],
  ["pre-chorus", "Pre-Chorus"],
  ["prechorus", "Pre-Chorus"],
  ["post chorus", "Post-Chorus"],
  ["post-chorus", "Post-Chorus"],
  ["postchorus", "Post-Chorus"],
  ["intro", "Intro"],
  ["outro", "Outro"],
  ["verse", "Verse"],
  ["chorus", "Chorus"],
  ["hook", "Chorus"],
  ["refrain", "Chorus"],
  ["bridge", "Bridge"],
  ["breakdown", "Breakdown"],
  ["break", "Breakdown"],
  ["drop", "Drop"],
  ["instrumental", "Instrumental"],
  ["interlude", "Instrumental"],
  ["solo", "Instrumental"],
  ["build", "Pre-Chorus"],
  ["tag", "Outro"]
];

export function classifySectionName(name) {
  const text = String(name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!text) return "Section";
  for (const [alias, kind] of SECTION_ALIASES) {
    const pattern = new RegExp(`(^| )${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( |$)`);
    if (pattern.test(text)) return kind;
  }
  return "Section";
}

function clampTempo(value) {
  return Math.min(200, Math.max(40, Math.round(value)));
}

function parseTempoToken(token) {
  const text = String(token ?? "").trim();
  let match = text.match(/^@\s*(\d{1,3})$/);
  if (match) return { tempo: clampTempo(Number(match[1])) };
  match = text.match(/^(\d{1,3})\s*bpm$/i);
  if (match) return { tempo: clampTempo(Number(match[1])) };
  if (/^half[\s-]?time$/i.test(text)) return { multiplier: 0.5 };
  if (/^double[\s-]?time$/i.test(text)) return { multiplier: 2 };
  return null;
}

const TEMPO_AT_SUFFIX = /(?:^|\s)@\s*(\d{1,3})\s*$/;
const TEMPO_BPM_SUFFIX = /(?:^|\s)(\d{1,3})\s*bpm\s*$/i;
const HALF_TIME_SUFFIX = /(?:^|\s)half[\s-]?time\s*$/i;
const DOUBLE_TIME_SUFFIX = /(?:^|\s)double[\s-]?time\s*$/i;

export function parseSectionTag(inner) {
  const raw = String(inner ?? "").trim();
  const separator = raw.search(/[|:]/);
  let name = raw;
  let rest = "";
  if (separator >= 0) {
    name = raw.slice(0, separator).trim();
    rest = raw.slice(separator + 1).trim();
  }

  const styles = [];
  let tempo = null;
  let tempoMultiplier = 1;

  for (const chunkRaw of rest.split(",")) {
    let chunk = chunkRaw.trim();
    if (!chunk) continue;
    for (let guard = 0; guard < 4; guard += 1) {
      let match = chunk.match(TEMPO_AT_SUFFIX) || chunk.match(TEMPO_BPM_SUFFIX);
      if (match) {
        tempo = clampTempo(Number(match[1]));
        chunk = chunk.slice(0, match.index).trim();
        continue;
      }
      if (HALF_TIME_SUFFIX.test(chunk)) {
        tempoMultiplier = 0.5;
        chunk = chunk.replace(HALF_TIME_SUFFIX, "").trim();
        continue;
      }
      if (DOUBLE_TIME_SUFFIX.test(chunk)) {
        tempoMultiplier = 2;
        chunk = chunk.replace(DOUBLE_TIME_SUFFIX, "").trim();
        continue;
      }
      break;
    }
    if (chunk) styles.push(chunk);
  }

  return {
    name: name || "Section",
    kind: classifySectionName(name),
    styles,
    tempo,
    tempoMultiplier,
    raw
  };
}

export function analyzeLyrics(input) {
  const rawLines = String(input ?? "").replace(/\r\n?/g, "\n").split("\n");
  const lines = [];
  const sections = [];
  let stanza = 0;
  let pendingBreak = false;
  let current = null;
  let hasStructure = false;

  const implicitSection = () => {
    if (current) return current;
    current = {
      name: "Verse",
      kind: "Verse",
      styles: [],
      tempo: null,
      tempoMultiplier: 1,
      tag: null,
      lines: []
    };
    sections.push(current);
    return current;
  };

  for (const raw of rawLines) {
    const text = raw.trim();
    if (/^\[[^\]]*\]$/.test(text)) {
      const inner = text.slice(1, -1).trim();
      if (!inner) continue;
      hasStructure = true;
      if (lines.length) pendingBreak = true;
      const tag = parseSectionTag(inner);
      current = {
        name: tag.name,
        kind: tag.kind,
        styles: tag.styles.slice(),
        tempo: tag.tempo,
        tempoMultiplier: tag.tempoMultiplier,
        tag: tag.raw,
        lines: []
      };
      sections.push(current);
      continue;
    }
    if (!text) {
      if (lines.length) pendingBreak = true;
      continue;
    }
    if (pendingBreak) {
      stanza += 1;
      pendingBreak = false;
    }
    const line = analyzeLine(text);
    const section = implicitSection();
    const entry = {
      ...line,
      index: lines.length,
      stanza,
      sectionIndex: sections.indexOf(section),
      sectionName: section.name,
      sectionKind: section.kind,
      sectionStyles: section.styles.slice(),
      sectionTempo: section.tempo,
      sectionTempoMultiplier: section.tempoMultiplier
    };
    lines.push(entry);
    section.lines.push(entry);
  }

  return {
    lines,
    lineCount: lines.length,
    syllableCount: lines.reduce((sum, line) => sum + line.syllables, 0),
    stanzaCount: lines.length ? stanza + 1 : 0,
    sections,
    sectionCount: sections.length,
    hasStructure
  };
}

export function parseSongText(input) {
  return analyzeLyrics(input);
}

export function planLyricPhrases(lines, availableBars) {
  const bars = Math.max(0, Math.floor(Number(availableBars) || 0));
  if (!lines.length || bars <= 0) {
    return { barsPerLine: 0, capacity: 0, placed: [], extra: lines.slice() };
  }
  const barsPerLine = lines.length * 2 <= bars ? 2 : 1;
  const capacity = Math.floor(bars / barsPerLine);
  return {
    barsPerLine,
    capacity,
    placed: lines.slice(0, capacity),
    extra: lines.slice(capacity)
  };
}

export function buildLyricRhythm(line, beats, rng) {
  const totalBeats = Math.max(0.5, Number(beats) || 0);
  const syllables = Math.max(0, line?.syllables ?? 0);
  const maxNotes = Math.max(1, Math.floor(totalBeats * 4));
  const count = Math.min(syllables, maxNotes);
  if (!count) return { notes: [], overflow: 0 };

  const spacing = Math.min(1, totalBeats / count);
  const grid = 0.25;
  const step = Math.max(grid, Math.round(spacing / grid) * grid);
  const notes = [];

  for (let i = 0; i < count; i += 1) {
    const beat = Math.min(totalBeats - grid, i * step);
    const next = i + 1 < count ? Math.min(totalBeats, (i + 1) * step) : totalBeats;
    const dur = Math.max(grid, (next - beat) * (rng ? rng.float(0.88, 0.96) : 0.92));
    const phoneme = line?.phonemes?.[i];
    notes.push({
      beat,
      dur,
      stress: Boolean(line?.stress?.[i]),
      vowel: line?.vowels?.[i] ?? "schwa",
      syllable: line?.syllableTokens?.[i] ?? "",
      onset: Array.isArray(phoneme?.onset) ? phoneme.onset.slice() : [],
      coda: Array.isArray(phoneme?.coda) ? phoneme.coda.slice() : []
    });
  }

  return { notes, overflow: syllables - count };
}

export function melodyFingerprint(seed, lyrics, notes) {
  const intervals = [];
  let previous = null;
  for (const note of notes) {
    if (previous !== null) intervals.push(Math.round(note.midi) - previous);
    previous = Math.round(note.midi);
  }
  return hashString(`${seed}|${lyrics}|${intervals.join(",")}`)
    .toString(16)
    .padStart(8, "0");
}

export function lyricSummary(text) {
  const analysis = analyzeLyrics(text);
  const label = analysis.syllableCount === 1 ? "syllable" : "syllables";
  return {
    ...analysis,
    text: `${analysis.lineCount} ${analysis.lineCount === 1 ? "line" : "lines"} · ${analysis.syllableCount} ${label}`
  };
}

export function buildLineSchedule(lines, notes) {
  const lineList = Array.isArray(lines) ? lines : Array.isArray(lines?.lines) ? lines.lines : [];
  const starts = new Map();
  for (const note of Array.isArray(notes) ? notes : []) {
    const index = note?.lineIndex;
    if (!Number.isInteger(index) || index < 0 || index >= lineList.length) continue;
    const beat = Number(note.beat) || 0;
    const previous = starts.get(index);
    if (previous === undefined || beat < previous) starts.set(index, beat);
  }
  return [...starts.entries()]
    .map(([lineIndex, beat]) => ({
      lineIndex,
      beat,
      text: String(lineList[lineIndex]?.text ?? "").trim()
    }))
    .filter((entry) => entry.text)
    .sort((a, b) => a.beat - b.beat || a.lineIndex - b.lineIndex);
}
