import { hashString } from "./seed.js";
import {
  FUNCTION_WORDS,
  knownSyllableCount,
  phonemizeWeakWord,
  syllabifyWord
} from "./phonemes.js";
import { syllablePhonemes } from "./voice.js";

function stripWord(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9'-]/g, "")
    .replace(/^[-']+|[-']+$/g, "");
}

const STRESS_INDEX = new Map([
  ["about", 1], ["above", 1], ["across", 1], ["again", 1], ["against", 1],
  ["ago", 1], ["ahead", 1], ["alive", 1], ["alone", 1], ["along", 1],
  ["aloud", 1], ["already", 1], ["although", 1], ["among", 1], ["another", 1],
  ["apart", 1], ["around", 1], ["aside", 1], ["awake", 1], ["aware", 1],
  ["away", 1], ["because", 1], ["become", 1], ["before", 1], ["begin", 1],
  ["behind", 1], ["below", 1], ["beneath", 1], ["beside", 1], ["between", 1],
  ["beyond", 1], ["career", 1], ["compare", 1], ["complete", 1], ["compose", 1],
  ["contain", 1], ["continue", 1], ["correct", 1], ["create", 1], ["decide", 1],
  ["declare", 1], ["defeat", 1], ["delay", 1], ["deny", 1], ["depend", 1],
  ["describe", 1], ["design", 1], ["destroy", 1], ["device", 1], ["direct", 1],
  ["divide", 1], ["effect", 1], ["elect", 1], ["employ", 1], ["enable", 1],
  ["enjoy", 1], ["enough", 1], ["escape", 1], ["event", 1], ["exact", 1],
  ["examine", 1], ["example", 1], ["except", 1], ["excite", 1], ["excuse", 1],
  ["exist", 1], ["expand", 1], ["expect", 1], ["explain", 1], ["explore", 1],
  ["express", 1], ["extend", 1], ["extreme", 1], ["forget", 1], ["forgive", 1],
  ["guitar", 1], ["hello", 1], ["hotel", 1], ["however", 1], ["idea", 1],
  ["ignore", 1], ["imagine", 1], ["important", 1], ["include", 1], ["indeed", 1],
  ["inform", 1], ["inside", 1], ["instead", 1], ["involve", 1], ["invite", 1],
  ["machine", 1], ["mistake", 1], ["myself", 1], ["neglect", 1], ["obey", 1],
  ["occur", 1], ["okay", 1], ["omit", 1], ["oppose", 1], ["ourselves", 1],
  ["outside", 1], ["perhaps", 1], ["police", 1], ["prefer", 1], ["prepare", 1],
  ["pretend", 1], ["prevent", 1], ["proceed", 1], ["produce", 1], ["propose", 1],
  ["protect", 1], ["provide", 1], ["receive", 1], ["refer", 1], ["refuse", 1],
  ["regard", 1], ["regret", 1], ["relax", 1], ["remain", 1], ["remember", 1],
  ["remove", 1], ["repair", 1], ["repeat", 1], ["reply", 1], ["report", 1],
  ["respect", 1], ["result", 1], ["return", 1], ["reveal", 1], ["success", 1],
  ["suggest", 1], ["support", 1], ["suppose", 1], ["surprise", 1], ["surround", 1],
  ["survive", 1], ["today", 1], ["together", 1], ["tonight", 1], ["understand", 2],
  ["unless", 1], ["until", 1], ["upon", 1], ["upset", 1], ["whatever", 1],
  ["whenever", 1], ["wherever", 1], ["whoever", 1], ["within", 1], ["without", 1],
  ["yourself", 1]
]);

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
  const known = knownSyllableCount(text);
  if (known > 0) return known;

  let normalized = text.replace(/'/g, "");
  if (normalized.length <= 2) return 1;
  if (normalized.endsWith("e") && !/[aeiouy]e$/.test(normalized)) {
    normalized = normalized.slice(0, -1);
  }

  const groups = normalized.match(/[aeiouy]+/g);
  let count = groups ? groups.length : 0;
  if (/[^aeiouy]le$/.test(text)) count += 1;
  if (/ed$/.test(text) && !/[td]ed$/.test(text) && count > 1) count -= 1;
  return Math.max(1, count);
}

export function analyzeLine(line) {
  const text = String(line ?? "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const stress = [];
  const vowels = [];
  const syllableTokens = [];
  const phonemes = [];
  const wordStart = [];
  const wordEnd = [];
  let syllables = 0;
  for (let w = 0; w < words.length; w += 1) {
    const word = words[w];
    const key = stripWord(word).replace(/['-]/g, "");
    const isFunction = FUNCTION_WORDS.has(key);
    const isFinal = w === words.length - 1;
    const reduce = isFunction && !isFinal;
    const count = countSyllables(word);
    let details = syllablePhonemes(word, count);
    if (reduce) {
      const weak = phonemizeWeakWord(word, count);
      if (weak) details = weak;
    }
    const spellings = syllabifyWord(word, count);
    const stressIndex = Math.min(STRESS_INDEX.get(key) ?? 0, Math.max(0, count - 1));
    syllables += count;
    for (let i = 0; i < count; i += 1) {
      const detail = details[i] || { token: "", vowel: "schwa", glide: null, onset: [], coda: [] };
      stress.push(i === stressIndex && (!isFunction || isFinal));
      vowels.push(detail.vowel ?? "schwa");
      syllableTokens.push(spellings[i] || detail.token || "");
      wordStart.push(i === 0);
      wordEnd.push(i === count - 1);
      phonemes.push({
        token: detail.token ?? "",
        vowel: detail.vowel ?? "schwa",
        glide: detail.glide ?? null,
        onset: Array.isArray(detail.onset) ? detail.onset.slice() : [],
        coda: Array.isArray(detail.coda) ? detail.coda.slice() : []
      });
    }
  }
  return { text, words, syllables, stress, vowels, syllableTokens, phonemes, wordStart, wordEnd };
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

const STANDALONE_SECTION_PATTERN = new RegExp(
  `^(?:${SECTION_ALIASES.map(([alias]) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?:\\s+\\d+)?\\s*[):.\\-–—]*$`,
  "i"
);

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
    if (STANDALONE_SECTION_PATTERN.test(text)) {
      if (lines.length) pendingBreak = true;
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

export function buildLyricRhythm(line, beats, rng, beatsPerBar = 4) {
  const totalBeats = Math.max(0.5, Number(beats) || 0);
  const meter = Math.max(1, Number(beatsPerBar) || 4);
  const syllables = Math.max(0, line?.syllables ?? 0);
  const maxNotes = Math.max(1, Math.floor(totalBeats * 4 + 1e-9));
  const count = Math.min(syllables, maxNotes);
  if (!count) return { notes: [], overflow: 0 };

  const density = count / totalBeats;
  const grid = density <= 1 ? 1 : density <= 2 ? 0.5 : 0.25;
  const minDur = 0.25;
  const maxHold = Math.max(1, meter);
  const required = (count - 1) * grid + minDur;
  const breath = Math.min(0.5, totalBeats * 0.125, Math.max(0, totalBeats - required));
  const phraseEnd = Math.max(minDur, totalBeats - breath);
  const onsets = [];

  for (let i = 0; i < count; i += 1) {
    const raw = count === 1 ? 0 : (i * phraseEnd) / count;
    let beat = Math.round(raw / grid) * grid;
    beat = Math.max(0, Math.min(beat, totalBeats - minDur));
    if (i === 0) {
      beat = 0;
    } else if (beat < onsets[i - 1] + Math.min(grid, minDur)) {
      beat = onsets[i - 1] + Math.min(grid, minDur);
    }
    onsets.push(beat);
  }

  const lastLimit = Math.max(0, phraseEnd - minDur);
  if (onsets[count - 1] > lastLimit) {
    onsets[count - 1] = Math.max(0, Math.floor(lastLimit / grid) * grid);
  }

  for (let i = 1; i < count; i += 1) {
    const stress = Boolean(line?.stress?.[i]);
    if (!stress) continue;
    const snapped = Math.round(onsets[i]);
    const next = i + 1 < count ? onsets[i + 1] : phraseEnd;
    const limit = i === count - 1 ? lastLimit : totalBeats - minDur;
    if (
      snapped > onsets[i - 1] + 1e-6 &&
      snapped <= limit &&
      next - snapped >= minDur
    ) {
      onsets[i] = snapped;
    }
  }

  const notes = [];
  for (let i = 0; i < count; i += 1) {
    const beat = onsets[i];
    const naturalEnd = i + 1 < count ? onsets[i + 1] : phraseEnd;
    const end = Math.min(naturalEnd, beat + maxHold);
    const humanized = (end - beat) * (rng ? rng.float(0.92, 0.98) : 0.95);
    const dur = Math.max(minDur, Math.min(maxHold, humanized));
    const phoneme = line?.phonemes?.[i];
    notes.push({
      beat,
      dur,
      stress: Boolean(line?.stress?.[i]),
      vowel: line?.vowels?.[i] ?? "schwa",
      glide: line?.phonemes?.[i]?.glide ?? null,
      syllable: line?.syllableTokens?.[i] ?? "",
      wordStart: line?.wordStart?.[i] ?? i === 0,
      wordEnd: line?.wordEnd?.[i] ?? true,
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
